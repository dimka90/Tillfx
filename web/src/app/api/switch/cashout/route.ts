import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isAddress, type Address, type Hex } from 'viem';
import { z } from 'zod';
import { getCurrentMerchant } from '@/lib/auth';
import { CELO_TOKENS, createCeloPublicClient, requireAttributionTag } from '@/lib/celo';
import { getAgentAddress } from '@/lib/registry-client';
import { readStore, recordProof } from '@/lib/store';
import {
  getSwitchCeloRates,
  getSwitchConfig,
  getSwitchPaymentStatus,
  initiateSwitchBankOfframp,
  initiateSwitchBankOnramp,
  listSwitchNigerianBanks,
  resolveSwitchBankAccount,
} from '@/lib/switch';

const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef' as const;

async function findRecentIncomingUsdtTx(
  walletAddress: Address,
): Promise<{ txHash: Hex; amountUsdt: number } | null> {
  try {
    const client = createCeloPublicClient();
    const latest = await client.getBlockNumber();
    const fromBlock = latest > 600n ? latest - 600n : 0n;
    const toTopic = `0x000000000000000000000000${walletAddress.slice(2).toLowerCase()}` as Hex;
    const logs = await client.request({
      method: 'eth_getLogs',
      params: [
        {
          address: CELO_TOKENS.USDT.address,
          fromBlock: `0x${fromBlock.toString(16)}`,
          toBlock: 'latest',
          topics: [ERC20_TRANSFER_TOPIC, null, toTopic],
        },
      ],
    });
    if (!Array.isArray(logs) || logs.length === 0) return null;
    const last = logs[logs.length - 1] as { transactionHash?: Hex; data?: Hex };
    if (!last?.transactionHash) return null;
    const amountUsdt = last.data ? Number(BigInt(last.data)) / 1e6 : 0;
    return { txHash: last.transactionHash, amountUsdt };
  } catch {
    return null;
  }
}

const bankActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('lookup'),
    bankCode: z.string().min(2),
    accountNumber: z.string().regex(/^\d{10}$/, 'Nigerian account number must be 10 digits'),
  }),
  z.object({
    action: z.literal('initiate'),
    bankCode: z.string().min(2),
    accountNumber: z.string().regex(/^\d{10}$/),
    accountName: z.string().min(2),
    amountUsdt: z.coerce.number().positive().max(10_000),
  }),
  z.object({
    action: z.literal('deposit'),
    amountNgn: z.coerce.number().min(1000, 'Minimum deposit is ₦1,000').max(10_000_000),
    walletAddress: z
      .string()
      .optional()
      .refine((v) => !v || isAddress(v), 'Invalid Celo wallet address'),
    holderName: z.string().trim().max(90).optional(),
  }),
  z.object({
    action: z.literal('status'),
    reference: z.string().min(4),
  }),
]);

export async function GET() {
  const cfg = getSwitchConfig();
  if (!cfg.configured) {
    return NextResponse.json({
      configured: false,
      asset: cfg.asset,
      rates: null,
      banks: [],
    });
  }

  try {
    const [rates, banks] = await Promise.all([
      getSwitchCeloRates(),
      listSwitchNigerianBanks().catch(() => []),
    ]);
    return NextResponse.json({
      configured: true,
      asset: cfg.asset,
      rates,
      banks,
    });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        asset: cfg.asset,
        error: err instanceof Error ? err.message : 'Switch rate lookup failed',
      },
      { status: 502 },
    );
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = bankActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid Switch bank request',
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === 'lookup') {
      const lookup = await resolveSwitchBankAccount({
        bankCode: parsed.data.bankCode,
        accountNumber: parsed.data.accountNumber,
      });
      return NextResponse.json(lookup);
    }

    if (parsed.data.action === 'status') {
      const payment = await getSwitchPaymentStatus(parsed.data.reference);
      const statusText = String(payment?.status ?? '');
      let settledUsdt: number | null = null;
      if (/complete|success|settled|paid/i.test(statusText)) {
        const raw = payment as unknown as Record<string, unknown>;
        const dest = (raw.destination ?? {}) as Record<string, unknown>;
        const src = (raw.source ?? {}) as Record<string, unknown>;
        const targetWallet = (getAgentAddress() ??
          '0xc2eC7f941DA344A70203Efd433185A92641E4C1d') as Address;

        const candidateHash =
          (typeof raw.tx_hash === 'string' && raw.tx_hash.startsWith('0x') && raw.tx_hash) ||
          (typeof raw.txHash === 'string' && raw.txHash.startsWith('0x') && raw.txHash) ||
          (typeof raw.hash === 'string' && raw.hash.startsWith('0x') && raw.hash) ||
          (typeof dest.tx_hash === 'string' && dest.tx_hash.startsWith('0x') && dest.tx_hash) ||
          null;

        const rpcMatch = candidateHash ? null : await findRecentIncomingUsdtTx(targetWallet);
        const txHash = (candidateHash ?? rpcMatch?.txHash ?? null) as Hex | null;
        const resolvedUsdt =
          Number(dest.amount ?? 0) || (rpcMatch ? rpcMatch.amountUsdt : 0);
        if (Number.isFinite(resolvedUsdt) && resolvedUsdt > 0) {
          settledUsdt = resolvedUsdt;
        }

        if (txHash) {
          const existing = readStore().proofs.some(
            (p) => p.txHash.toLowerCase() === txHash.toLowerCase(),
          );
          if (!existing) {
            const amountNgn = Number(src.amount ?? raw.amount ?? 0);
            const ngnSuffix =
              Number.isFinite(amountNgn) && amountNgn > 0
                ? ` (₦${Math.round(amountNgn).toLocaleString('en-NG')})`
                : '';
            const usdtLabel =
              settledUsdt !== null
                ? `+$${settledUsdt.toFixed(2)} USDT`
                : 'Settled';

            recordProof({
              kind: 'switch_ramp',
              label: `Naira bank deposit${ngnSuffix}`,
              txHash,
              attributionTag: requireAttributionTag(),
              recipient: targetWallet,
              amountLabel: usdtLabel,
            });
          }
        }
      }
      return NextResponse.json({ payment, settledUsdt });
    }

    if (parsed.data.action === 'deposit') {
      const merchant = await getCurrentMerchant();
      const targetWallet =
        parsed.data.walletAddress ||
        merchant?.walletAddress ||
        getAgentAddress() ||
        '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';

      const onramp = await initiateSwitchBankOnramp({
        reference: randomUUID(),
        amountNgn: parsed.data.amountNgn,
        walletAddress: targetWallet,
        holderName: parsed.data.holderName || merchant?.businessName || 'TillFX Merchant',
      });
      return NextResponse.json({ onramp, destinationWallet: targetWallet }, { status: 201 });
    }

    const refundAddress =
      getAgentAddress() ?? '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
    const offramp = await initiateSwitchBankOfframp({
      reference: randomUUID(),
      amountUsdt: parsed.data.amountUsdt,
      bankCode: parsed.data.bankCode,
      accountNumber: parsed.data.accountNumber,
      accountName: parsed.data.accountName,
      refundAddress,
    });
    return NextResponse.json({ offramp }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Switch bank operation failed',
      },
      { status: 502 },
    );
  }
}
