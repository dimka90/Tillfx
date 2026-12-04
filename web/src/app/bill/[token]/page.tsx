import { BillPortalClient } from '@/components/bill-portal-client';
import { TopNav } from '@/components/nav';

export default async function SupplierBillPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <div className="min-h-screen bg-[#f6f7f6]">
      <TopNav />
      <BillPortalClient token={token} />
    </div>
  );
}
