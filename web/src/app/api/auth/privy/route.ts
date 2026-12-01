import { NextRequest, NextResponse } from 'next/server';
import { isAddress, type Address } from 'viem';
import { z } from 'zod';
import {
  deriveDisplayNameFromEmail,
  findMerchantByEmail,
  findMerchantByWallet,
  registerMerchant,
  setMerchantSessionCookie,
  toPublicMerchant,
} from '@/lib/auth';
import { mutateStore } from '@/lib/store';

const privySyncSchema = z.object({
  privyUserId: z.string().min(4),
  email: z.string().email().optional().nullable(),
  googleName: z.string().trim().min(1).max(80).optional().nullable(),
  walletAddress: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || isAddress(v), 'Invalid wallet address'),
});

/**
 * Syncs an authenticated Privy session (Google social login, Email OTP, or Celo wallet)
 * into a local TillFX merchant account and issues the signed HttpOnly session cookie.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = privySyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid Privy session payload' }, { status: 400 });
  }

  const normalizedEmail =
    parsed.data.email?.trim().toLowerCase() ||
    (parsed.data.walletAddress
      ? `${parsed.data.walletAddress.toLowerCase()}@wallet.tillfx.celo`
      : `${parsed.data.privyUserId.replace(/[^a-zA-Z0-9_-]/g, '')}@privy.tillfx.celo`);

  const walletAddress = (parsed.data.walletAddress ?? null) as Address | null;

  let merchant =
    (parsed.data.email ? findMerchantByEmail(normalizedEmail) : null) ??
    (parsed.data.walletAddress
      ? findMerchantByWallet(parsed.data.walletAddress as Address)
      : null) ??
    findMerchantByEmail(normalizedEmail);

  if (!merchant) {
    const derivedName =
      parsed.data.googleName?.trim() ||
      (parsed.data.email ? deriveDisplayNameFromEmail(parsed.data.email) : null) ||
      (walletAddress ? `Merchant ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}` : 'TillFX Workspace');

    merchant = registerMerchant({
      email: normalizedEmail,
      businessName: derivedName,
      walletAddress,
    });
  } else if (walletAddress && merchant.walletAddress?.toLowerCase() !== walletAddress.toLowerCase()) {
    const merchantId = merchant.id;
    mutateStore((db) => {
      const m = db.merchants.find((x) => x.id === merchantId);
      if (m) m.walletAddress = walletAddress;
    });
    merchant = { ...merchant, walletAddress };
  }

  await setMerchantSessionCookie(merchant.id);
  return NextResponse.json({ merchant: toPublicMerchant(merchant) });
}
