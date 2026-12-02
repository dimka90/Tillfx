import { TillClient } from '@/components/till-client';
import { WorkspaceShell } from '@/components/workspace-shell';
import { getCurrentMerchant } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function TillPage() {
  const merchant = await getCurrentMerchant();

  return (
    <WorkspaceShell activeNav="checkout" merchant={merchant}>
      <TillClient />
    </WorkspaceShell>
  );
}
