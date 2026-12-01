import { DashboardClient } from '@/components/dashboard-client';
import { TopNav } from '@/components/nav';

export default function DashboardPage() {
  return (
    <div className="min-h-screen">
      <TopNav />
      <DashboardClient />
    </div>
  );
}
