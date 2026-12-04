import { TopNav } from '@/components/nav';
import { DemoShopClient } from '@/components/demo-shop-client';

export default function DemoShopPage() {
  return (
    <div className="min-h-screen bg-[#f6f7f6]">
      <TopNav />
      <DemoShopClient />
    </div>
  );
}
