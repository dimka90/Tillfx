import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  findMerchantByEmail,
  registerMerchant,
  setMerchantSessionCookie,
  toPublicMerchant,
  verifyPassword,
} from '@/lib/auth';
import { getAgentAddress } from '@/lib/registry-client';
import { createShopRecord, readStore } from '@/lib/store';

const loginSchema = z.union([
  z.object({
    demo: z.literal(true),
  }),
  z.object({
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(1, 'Enter your password'),
  }),
]);

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid login details' },
      { status: 400 },
    );
  }

  // One-click Demo Merchant access for hackathon judges & quick previews
  if ('demo' in parsed.data && parsed.data.demo) {
    const demoEmail = 'judge@lagosroast.ng';
    let merchant = findMerchantByEmail(demoEmail);
    const defaultWallet =
      getAgentAddress() ?? ('0xc2eC7f941DA344A70203Efd433185A92641E4C1d' as const);

    if (!merchant) {
      merchant = registerMerchant({
        email: demoEmail,
        businessName: 'Lagos Craft Roasters',
        walletAddress: defaultWallet,
      });
    }

    const db = readStore();
    if (db.shops.length === 0) {
      createShopRecord({
        merchantId: merchant.id,
        name: 'Lagos Craft Roasters',
        ownerAddress: defaultWallet,
        payoutAddress: defaultWallet,
        treasuryWallet: defaultWallet,
        agentWallet: defaultWallet,
        settlementCurrency: 'USDT',
      });
    }

    await setMerchantSessionCookie(merchant.id);
    return NextResponse.json({ merchant: toPublicMerchant(merchant), demo: true });
  }

  const { email, password } = parsed.data as { email: string; password: string };
  const merchant = findMerchantByEmail(email);
  if (!merchant || !verifyPassword(password, merchant.passwordHash)) {
    return NextResponse.json(
      { error: 'Incorrect email or password. Need an account? Switch to Create Account.' },
      { status: 401 },
    );
  }

  await setMerchantSessionCookie(merchant.id);
  return NextResponse.json({ merchant: toPublicMerchant(merchant) });
}
