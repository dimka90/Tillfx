import { TopNav } from '@/components/nav';
import { TillClient } from '@/components/till-client';

export const dynamic = 'force-dynamic';

export default function TillPage() {
  return (
    <div className="min-h-screen bg-[var(--app-bg)]">
      <TopNav />
      <TillClient />
    </div>
  );
}
