import { redirect } from 'next/navigation';
import { DashboardClient } from '@/components/dashboard-client';
import { getCurrentMerchant } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const VALID_TABS = new Set(['dashboard', 'cashout', 'agent', 'shop']);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; view?: string }>;
}) {
  const merchant = await getCurrentMerchant();
  if (!merchant) {
    redirect('/login?next=/dashboard');
  }

  const params = await searchParams;
  const rawTab = params.tab ?? 'dashboard';
  const initialTab = (VALID_TABS.has(rawTab) ? rawTab : 'dashboard') as
    | 'dashboard'
    | 'cashout'
    | 'agent'
    | 'shop';
  const initialAgentView = params.view === 'guardrails' ? 'guardrails' : 'chat';

  return (
    <DashboardClient
      merchant={merchant}
      initialTab={initialTab}
      initialAgentView={initialAgentView}
    />
  );
}
