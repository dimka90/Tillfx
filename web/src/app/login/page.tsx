import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { LoginClient } from '@/components/login-client';
import { getCurrentMerchant } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const merchant = await getCurrentMerchant();
  if (merchant) {
    redirect('/dashboard');
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <LoginClient />
    </Suspense>
  );
}
