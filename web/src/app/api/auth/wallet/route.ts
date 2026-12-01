import { NextRequest, NextResponse } from 'next/server';
import { isAddress, verifyMessage, type Address, type Hex } from 'viem';
import { z } from 'zod';
import {
  findMerchantByWallet,
  registerMerchant,
  setMerchantSessionCookie,
  toPublicMerchant,
} from '@/lib/auth';

const walletAuthSchema = z.object({
  address: z.string().refine((v) => isAddress(v), 'Invalid Celo wallet address'),
  message: z.string().min(10),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/, 'Invalid wallet signature'),
  businessName: z.string().trim().min(2).max(80).optional(),
});

/**
 * Cryptographic Celo wallet sign-in (MetaMask / MiniPay personal_sign verified via viem).
 * First sign-in automatically creates a merchant profile tied to the Celo wallet.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = walletAuthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid wallet authentication payload' }, { status: 400 });
  }

  const address = parsed.data.address as Address;
  const valid = await verifyMessage({
    address,
    message: parsed.data.message,
    signature: parsed.data.signature as Hex,
  }).catch(() => false);

  if (!valid) {
    return NextResponse.json(
      { error: 'Wallet signature verification failed. Please sign the message again.' },
      { status: 401 },
    );
  }

  let merchant = findMerchantByWallet(address);
  if (!merchant) {
    const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
    merchant = registerMerchant({
      email: `${address.toLowerCase()}@wallet.tillfx.celo`,
      businessName: parsed.data.businessName || `Merchant ${short}`,
      walletAddress: address,
    });
  }

  await setMerchantSessionCookie(merchant.id);
  return NextResponse.json({ merchant: toPublicMerchant(merchant) });
}
