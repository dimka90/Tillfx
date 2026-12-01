import { TopNav } from '@/components/nav';
import { DemoShopClient } from '@/components/demo-shop-client';

export default function DemoShopPage() {
  return (
    <div className="min-h-screen bg-[var(--app-bg)]">
      <TopNav />
      <DemoShopClient />
    </div>
  );
}
