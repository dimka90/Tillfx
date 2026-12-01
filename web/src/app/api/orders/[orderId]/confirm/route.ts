import { NextRequest, NextResponse } from 'next/server';
import { decodeEventLog, type Address, type Hex } from 'viem';
import { z } from 'zod';
import {
  CELO_TOKENS,
  createCeloPublicClient,
  erc20Abi,
  formatMinorUnits,
  requireAttributionTag,
  verifyTransactionTag,
} from '@/lib/celo';
import { mutateStore, readStore, recordProof } from '@/lib/store';

const confirmSchema = z.object({
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'Invalid Celo tx hash'),
  token: z.enum(['CNGN', 'USDT']).default('CNGN'),
});

/**
 * Verifies an on-chain Celo Mainnet ERC-20 Transfer (cNGN or USD₮) straight into the
 * shop's verified payoutAddress or treasuryWallet, checks its ERC-8021 attribution tag,
 * and marks the TillFX order paid.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Valid Celo transaction hash and token (CNGN or USDT) required.' },
      { status: 400 },
    );
  }

  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  const shop = db.shops.find((s) => s.id === order.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }
  if (order.status === 'paid' || order.status === 'swept') {
    return NextResponse.json({ order });
  }

  const txHash = parsed.data.txHash as Hex;
  const tokenCfg = parsed.data.token === 'USDT' ? CELO_TOKENS.USDT : CELO_TOKENS.CNGN;
  const expectedMin =
    parsed.data.token === 'USDT'
      ? (BigInt(order.amountUsdtMinor) * 98n) / 100n
      : (BigInt(order.amountNgnMinor) * 98n) / 100n;

  const publicClient = createCeloPublicClient();
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash }).catch(() => null);
  if (!receipt || receipt.status !== 'success') {
    return NextResponse.json(
      { error: 'Transaction not found or reverted on Celo Mainnet.' },
      { status: 400 },
    );
  }

  const allowedRecipients = new Set([
    shop.payoutAddress.toLowerCase(),
    shop.treasuryWallet.toLowerCase(),
  ]);

  let matchedPayer: Address | null = null;
  let matchedValue = 0n;

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== tokenCfg.address.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({
        abi: erc20Abi,
        data: log.data,
        topics: log.topics,
      });
      if (
        decoded.eventName === 'Transfer' &&
        allowedRecipients.has(decoded.args.to.toLowerCase()) &&
        decoded.args.value >= expectedMin
      ) {
        matchedPayer = decoded.args.from;
        matchedValue = decoded.args.value;
        break;
      }
    } catch {
      // Skip non-Transfer logs
    }
  }

  if (!matchedPayer) {
    return NextResponse.json(
      {
        error: `No matching ${tokenCfg.displaySymbol} transfer of at least ${formatMinorUnits(expectedMin)} to ${shop.name}'s verified payout address found in this transaction.`,
      },
      { status: 400 },
    );
  }

  const decodedTag = await verifyTransactionTag(txHash, publicClient).catch(() => null);
  const tag = decodedTag?.codes?.[0] ?? requireAttributionTag();

  const updated = mutateStore((d) => {
    const target = d.orders.find((o) => o.id === order.id);
    if (!target) return null;
    target.status = 'paid';
    target.paymentMethod = parsed.data.token === 'USDT' ? 'usdt_wallet' : 'cngn_wallet';
    target.payerAddress = matchedPayer;
    target.txHash = txHash;
    target.paidAt = new Date().toISOString();
    return target;
  });

  recordProof({
    kind: parsed.data.token === 'CNGN' ? 'cngn_payout' : 'x402_checkout',
    label: `Checkout #${order.reference} paid ${formatMinorUnits(matchedValue)} ${tokenCfg.displaySymbol} to "${shop.name}"`,
    txHash,
    attributionTag: tag,
    recipient: shop.payoutAddress,
    amountLabel: `${formatMinorUnits(matchedValue)} ${tokenCfg.displaySymbol}`,
  });

  return NextResponse.json({
    order: updated,
    verifiedTagCodes: decodedTag?.codes ?? [],
  });
}
