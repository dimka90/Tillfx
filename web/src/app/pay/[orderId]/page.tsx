import Link from 'next/link';
import { TopNav } from '@/components/nav';
import { CheckoutClient } from '@/components/checkout-client';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function PayOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ embed?: string }>;
}) {
  const { orderId } = await params;
  const { embed } = await searchParams;
  const isEmbedded = embed === '1' || embed === 'true';

  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  const shop = order ? db.shops.find((s) => s.id === order.shopId) : null;

  if (!order || !shop) {
    return (
      <div className="min-h-screen">
        {!isEmbedded && <TopNav />}
        <main className="mx-auto max-w-lg px-6 py-16 text-center">
          <h1 className="text-2xl font-bold text-white">Checkout Order Not Found</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Order <code className="text-white">{orderId}</code> does not exist or has expired.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/till"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black"
            >
              Open QR Till
            </Link>
            <Link
              href="/demo-shop"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-white"
            >
              Try Demo Shop
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className={isEmbedded ? 'min-h-screen bg-[var(--bg)]' : 'min-h-screen'}>
      {!isEmbedded && <TopNav />}
      <CheckoutClient
        orderId={order.id}
        initialOrder={order}
        initialShop={{
          id: shop.id,
          slug: shop.slug,
          name: shop.name,
          payoutAddress: shop.payoutAddress,
          treasuryWallet: shop.treasuryWallet,
          settlementCurrency: shop.settlementCurrency,
          paused: shop.paused,
          registryTxHash: shop.registryTxHash,
        }}
        embedded={isEmbedded}
      />
    </div>
  );
}
