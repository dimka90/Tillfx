import { NextRequest, NextResponse } from 'next/server';
import { isAddress, type Address } from 'viem';
import { z } from 'zod';
import {
  registerMerchant,
  setMerchantSessionCookie,
  toPublicMerchant,
} from '@/lib/auth';
import { getAgentAddress } from '@/lib/registry-client';

const registerSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your business name').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  walletAddress: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isAddress(v), 'Enter a valid Celo 0x wallet address'),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid registration details';
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  try {
    const wallet = (parsed.data.walletAddress || getAgentAddress() || null) as Address | null;
    const merchant = registerMerchant({
      businessName: parsed.data.businessName,
      email: parsed.data.email,
      password: parsed.data.password,
      walletAddress: wallet,
    });
    await setMerchantSessionCookie(merchant.id);
    return NextResponse.json({ merchant: toPublicMerchant(merchant) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration failed' },
      { status: 409 },
    );
  }
}
