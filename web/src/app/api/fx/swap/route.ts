import { NextRequest, NextResponse } from 'next/server';
import { privateKeyToAccount } from 'viem/accounts';
import { z } from 'zod';
import { getCurrentMerchant } from '@/lib/auth';
import {
  CELO_TOKENS,
  createCeloPublicClient,
  createTaggedWalletClient,
  erc20Abi,
  formatMinorUnits,
  requireAttributionTag,
} from '@/lib/celo';
import { getAgentPrivateKey } from '@/lib/registry-client';
import { recordProof } from '@/lib/store';
import {
  computeNgnPerUsdt,
  executeTaggedTextileSwap,
  requestTextileFirmQuote,
  signTakerControlProof,
} from '@/lib/textile-fx';

const swapSchema = z.object({
  direction: z.enum(['usdt_to_cngn', 'cngn_to_usdt']),
  amount: z.coerce.number().positive(),
});

function toMinorUnits(value: number): bigint {
  const fixed = value.toFixed(6);
  const [whole, frac = ''] = fixed.split('.');
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6));
}

export async function POST(request: NextRequest) {
  const merchant = await getCurrentMerchant();
  if (!merchant) {
    return NextResponse.json({ error: 'Sign in to execute Textile FX swaps.' }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = swapSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a valid swap direction and positive amount.', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { direction, amount } = parsed.data;
  if (direction === 'usdt_to_cngn' && (amount < 1 || amount > 1000)) {
    return NextResponse.json(
      { error: 'Textile FX firm RFQ minimum is $1.00 USDT (max $1,000).' },
      { status: 400 },
    );
  }
  if (direction === 'cngn_to_usdt' && (amount < 1500 || amount > 1_500_000)) {
    return NextResponse.json(
      { error: 'Textile FX firm RFQ minimum is ₦1,500 cNGN (max ₦1,500,000).' },
      { status: 400 },
    );
  }

  const pk = getAgentPrivateKey();
  if (!pk) {
    return NextResponse.json(
      { error: 'Treasury signing key is not configured on this server.' },
      { status: 503 },
    );
  }

  const sellToken =
    direction === 'usdt_to_cngn' ? CELO_TOKENS.USDT.address : CELO_TOKENS.CNGN.address;
  const buyToken =
    direction === 'usdt_to_cngn' ? CELO_TOKENS.CNGN.address : CELO_TOKENS.USDT.address;
  const sellSymbol = direction === 'usdt_to_cngn' ? 'USDT' : 'cNGN';
  const buySymbol = direction === 'usdt_to_cngn' ? 'cNGN' : 'USDT';
  const sellMinor = toMinorUnits(amount);

  try {
    const tag = requireAttributionTag();
    const account = privateKeyToAccount(pk);
    const publicClient = createCeloPublicClient();

    const [balance, buyBalanceBefore] = await Promise.all([
      publicClient.readContract({
        address: sellToken,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account.address],
      }),
      publicClient.readContract({
        address: buyToken,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account.address],
      }),
    ]);

    if (balance < sellMinor) {
      return NextResponse.json(
        {
          error: `Insufficient ${sellSymbol} treasury balance. Available: ${formatMinorUnits(balance)} ${sellSymbol}, requested: ${formatMinorUnits(sellMinor)} ${sellSymbol}.`,
        },
        { status: 400 },
      );
    }

    const takerProof = await signTakerControlProof(account);
    const quote = await requestTextileFirmQuote({
      sellToken,
      buyToken,
      sellAmount: sellMinor.toString(),
      taker: account.address,
      takerProof,
    });

    if (quote.status === 'no_quote' || !quote.transactions?.swap) {
      return NextResponse.json(
        {
          error: `Textile FX makers returned no firm quote right now for ${formatMinorUnits(sellMinor)} ${sellSymbol} → ${buySymbol}. Try again in a moment.`,
        },
        { status: 502 },
      );
    }

    const walletClient = createTaggedWalletClient(pk, { attributionTag: tag });
    const swapRes = await executeTaggedTextileSwap({
      walletClient,
      sellToken,
      quote,
      attributionTag: tag,
    });

    // Read actual on-chain buyToken delta so receipts reflect the true settled amount
    const buyBalanceAfter = await publicClient
      .readContract({
        address: buyToken,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account.address],
      })
      .catch(() => buyBalanceBefore);
    const onChainBuyDelta =
      buyBalanceAfter > buyBalanceBefore ? buyBalanceAfter - buyBalanceBefore : 0n;

    const actualSellMinor = quote.sellAmount ?? sellMinor.toString();
    const actualBuyMinor =
      onChainBuyDelta > 0n
        ? onChainBuyDelta.toString()
        : quote.buyAmount && quote.buyAmount !== '0'
          ? quote.buyAmount
          : '0';
    const ngnPerUsdt =
      actualBuyMinor !== '0'
        ? computeNgnPerUsdt({
            sellToken,
            sellAmount: actualSellMinor,
            buyAmount: actualBuyMinor,
          })
        : null;

    const sellFormatted = formatMinorUnits(actualSellMinor);
    const buyFormatted = formatMinorUnits(actualBuyMinor);

    recordProof({
      kind: 'textile_swap',
      label: `Textile FX swap ${sellFormatted} ${sellSymbol} → ${buyFormatted} ${buySymbol}`,
      txHash: swapRes.txHash,
      attributionTag: tag,
      amountLabel:
        direction === 'usdt_to_cngn'
          ? `+₦${Number(buyFormatted).toLocaleString('en-NG', { maximumFractionDigits: 2 })} cNGN`
          : `+$${Number(buyFormatted).toFixed(2)} USDT`,
    });

    return NextResponse.json({
      ok: true,
      direction,
      quoteId: quote.id ?? null,
      sellSymbol,
      buySymbol,
      sellAmountFormatted: sellFormatted,
      buyAmountFormatted: buyFormatted,
      ngnPerUsdt,
      txHash: swapRes.txHash,
      approvalTxHash: swapRes.approvalTxHash ?? null,
      permit2ApprovalTxHash: swapRes.permit2ApprovalTxHash ?? null,
      attributionTag: tag,
      explorerUrl: `https://celoscan.io/tx/${swapRes.txHash}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Textile FX swap execution failed.' },
      { status: 500 },
    );
  }
}
