import { NextResponse } from 'next/server';
import { clearMerchantSessionCookie } from '@/lib/auth';

export async function POST() {
  await clearMerchantSessionCookie();
  return NextResponse.json({ ok: true });
}
