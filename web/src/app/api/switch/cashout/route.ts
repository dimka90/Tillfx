import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAgentAddress } from '@/lib/registry-client';
import {
  getSwitchCeloRates,
  getSwitchConfig,
  initiateSwitchBankOfframp,
  listSwitchNigerianBanks,
  resolveSwitchBankAccount,
} from '@/lib/switch';

const cashoutActionSchema = z.discriminatedUnion('action', [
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
  const parsed = cashoutActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid Switch cash-out request', details: parsed.error.flatten() },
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

    const refundAddress =
      getAgentAddress() ?? '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
    const offramp = await initiateSwitchBankOfframp({
      reference: `TFX-OUT-${randomBytes(4).toString('hex').toUpperCase()}`,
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
