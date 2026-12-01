import { redirect } from 'next/navigation';
import { DashboardClient } from '@/components/dashboard-client';
import { getCurrentMerchant } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const merchant = await getCurrentMerchant();
  if (!merchant) {
    redirect('/login?next=/dashboard');
  }

  return <DashboardClient merchant={merchant} />;
}
