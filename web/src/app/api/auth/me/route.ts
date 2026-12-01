import { NextResponse } from 'next/server';
import { getCurrentMerchant } from '@/lib/auth';

export async function GET() {
  const merchant = await getCurrentMerchant();
  return NextResponse.json({ merchant });
}
