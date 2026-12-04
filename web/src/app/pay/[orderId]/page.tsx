import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { CheckoutClient } from '@/components/checkout-client';
import { expireStaleOrders, readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

function CheckoutTopBar() {
  return (
    <header className="border-b border-[#ecefed] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[960px] items-center justify-between px-5 py-3.5 sm:px-8">
        <BrandLogo />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef8f3] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Secured on Celo
        </span>
      </div>
    </header>
  );
}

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

  expireStaleOrders();
  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  const shop = order ? db.shops.find((s) => s.id === order.shopId) : null;

  if (!order || !shop) {
    return (
      <div className="min-h-screen bg-[#f6f7f6]">
        {!isEmbedded && <CheckoutTopBar />}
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
      {!isEmbedded && <CheckoutTopBar />}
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
