import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  findOrCreatePasswordlessMerchant,
  setMerchantSessionCookie,
  toPublicMerchant,
} from '@/lib/auth';

const emailAuthSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

/**
 * Passwordless single-field email sign-in / account creation.
 * Zero onboarding friction: no password and no upfront business questionnaire.
 * Users land straight in /dashboard and choose what to set up after signing in.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = emailAuthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address.' },
      { status: 400 },
    );
  }

  const { merchant, isNew } = findOrCreatePasswordlessMerchant(parsed.data.email);
  await setMerchantSessionCookie(merchant.id);

  return NextResponse.json(
    { merchant: toPublicMerchant(merchant), isNew },
    { status: isNew ? 201 : 200 },
  );
}
