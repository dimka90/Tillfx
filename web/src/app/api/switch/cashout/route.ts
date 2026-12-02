import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isAddress } from 'viem';
import { z } from 'zod';
import { getCurrentMerchant } from '@/lib/auth';
import { getAgentAddress } from '@/lib/registry-client';
import {
  getSwitchCeloRates,
  getSwitchConfig,
  getSwitchPaymentStatus,
  initiateSwitchBankOfframp,
  initiateSwitchBankOnramp,
  listSwitchNigerianBanks,
  resolveSwitchBankAccount,
} from '@/lib/switch';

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
      return NextResponse.json({ payment });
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
