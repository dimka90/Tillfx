import Link from 'next/link';
import { CheckoutClient } from '@/components/checkout-client';
import { CheckoutTopBar } from '@/components/checkout-top-bar';
import { getCurrentMerchant } from '@/lib/auth';
import { expireStaleOrders, readStore } from '@/lib/store';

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
  const merchant = isEmbedded ? null : await getCurrentMerchant();
  const isAuthenticated = Boolean(merchant);

  expireStaleOrders();
  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  const shop = order ? db.shops.find((s) => s.id === order.shopId) : null;

  if (!order || !shop) {
    return (
      <div className="min-h-screen bg-[#f6f7f6]">
        {!isEmbedded && <CheckoutTopBar isAuthenticated={isAuthenticated} />}
        <main className="mx-auto max-w-lg px-6 py-20 text-center">
          <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
            Checkout Order Not Found
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Order <code className="font-mono text-[var(--ink)]">{orderId}</code> does not exist or
            has expired.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/till"
              className="rounded-full bg-[var(--ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#232a27]"
            >
              Open Checkout
            </Link>
            <Link
              href="/demo-shop"
              className="rounded-full border border-[#e0e4e2] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--ink)] hover:border-[var(--ink)]"
            >
              Try Demo Shop
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className={isEmbedded ? 'min-h-screen bg-white' : 'min-h-screen bg-[#f6f7f6]'}>
      {!isEmbedded && <CheckoutTopBar isAuthenticated={isAuthenticated} />}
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
