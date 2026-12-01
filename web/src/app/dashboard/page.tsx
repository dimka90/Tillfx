import { redirect } from 'next/navigation';
import { DashboardClient } from '@/components/dashboard-client';
import { TopNav } from '@/components/nav';
import { getCurrentMerchant } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const merchant = await getCurrentMerchant();
  if (!merchant) {
    redirect('/login?next=/dashboard');
  }

  return (
    <div className="min-h-screen bg-[var(--app-bg)]">
      <TopNav />
      <DashboardClient merchant={merchant} />
    </div>
  );
}
