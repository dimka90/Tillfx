'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Coffee,
  Copy,
  Flame,
  Loader2,
  Package,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';

interface Product {
  id: string;
  name: string;
  weight: string;
  tagline: string;
  priceNgn: number;
  approxUsdt: string;
  badge: string;
  tone: 'emerald' | 'warm' | 'neutral';
  icon: 'sample' | 'roast' | 'crate';
}

const PRODUCTS: Product[] = [
  {
    id: 'espresso-bag',
    name: 'Mambilla Single-Origin',
    weight: '100g sample bag',
    tagline: 'Light-cost live Celo Mainnet test item — small-batch roasted fresh in Lagos.',
    priceNgn: 1500,
    approxUsdt: '≈ $1.04 USDT',
    badge: 'Live test item',
    tone: 'emerald',
    icon: 'sample',
  },
  {
    id: 'abeokuta-roast',
    name: 'Abeokuta Dark Roast',
    weight: '500g whole beans',
    tagline: 'Rich cocoa & toasted hazelnut notes with same-day dispatch across Lagos.',
    priceNgn: 7500,
    approxUsdt: '≈ $5.20 USDT',
    badge: 'Most popular',
    tone: 'warm',
    icon: 'roast',
  },
  {
    id: 'office-coldbrew',
    name: 'Office Cold Brew Crate',
    weight: '12 chilled bottles',
    tagline: 'Ready-to-drink cold brew for teams, studios, and founders across VI & Ikeja.',
    priceNgn: 18000,
    approxUsdt: '≈ $12.50 USDT',
    badge: 'Team pack',
    tone: 'neutral',
    icon: 'crate',
  },
];

declare global {
  interface Window {
    TillFX?: {
      version: string;
      checkout: (options: {
        shop: string;
        amountNgn: number;
        description: string;
        onSuccess?: (order: { reference?: string; txHash?: string }) => void;
        onError?: (err: Error) => void;
      }) => Promise<unknown>;
      close: () => void;
    };
  }
}

export function DemoShopClient() {
  const [sdkReady, setSdkReady] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [paidOrder, setPaidOrder] = useState<{ reference?: string; txHash?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [origin, setOrigin] = useState('https://tillfx.app');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
      if (window.TillFX) setSdkReady(true);
    }
  }, []);

  const snippet = `<script src="${origin}/checkout.js"></script>
<button onclick="TillFX.checkout({ shop: 'demo-roasters', amountNgn: 1500, description: 'Single-Origin Coffee' })">
  Pay ₦1,500 with TillFX
</button>`;

  async function launchCheckout(product: Product) {
    setError(null);
    if (!window.TillFX) {
      setError('checkout.js is still loading — try again in a second.');
      return;
    }
    setBusyId(product.id);
    try {
      await window.TillFX.checkout({
        shop: 'demo-roasters',
        amountNgn: product.priceNgn,
        description: `${product.name} (${product.weight})`,
        onSuccess: (order) => {
          setPaidOrder(order);
        },
        onError: (err) => {
          setError(err.message);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed to open');
    } finally {
      setBusyId(null);
    }
  }

  function copySnippet() {
    void navigator.clipboard.writeText(snippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  }

  return (
    <>
      <Script
        src="/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setSdkReady(true)}
      />

      <main className="mx-auto flex max-w-[1040px] flex-col gap-6 px-5 py-7 sm:px-6 sm:py-10">
        {/* Clean Elevated Storefront Header */}
        <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--ink)] text-white shadow-[0_4px_12px_rgba(17,21,20,0.12)]">
                <Coffee className="h-5 w-5" strokeWidth={1.9} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-[26px]">
                    Lagos Craft Roasters
                  </h1>
                  <span className="rounded-full bg-[#f4f6f5] px-2.5 py-0.5 text-[11px] font-semibold text-[#525c59]">
                    Storefront demo
                  </span>
                </div>
                <p className="mt-1 text-[13.5px] text-[#6d7774]">
                  Powered by TillFX&apos;s 2-line <code className="font-mono text-xs text-[var(--ink)]">checkout.js</code> — click any product to open the embedded checkout modal.
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-[#e6eae8] bg-[#fafbfa] px-3.5 py-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  sdkReady ? 'bg-[var(--brand)]' : 'bg-[#d9a23b]'
                }`}
              />
              {sdkReady ? 'checkout.js ready' : 'Loading SDK…'}
            </span>
          </div>
        </section>

        {paidOrder && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#cde6db] bg-[#eef8f3] px-5 py-4 text-xs font-medium text-[var(--brand-hover)]">
            <span className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand)]" />
              <span>
                <strong>Payment confirmed!</strong> Order{' '}
                <code className="font-mono font-semibold text-[var(--ink)]">
                  {paidOrder.reference || 'paid'}
                </code>{' '}
                received via <code className="font-mono">TillFX.checkout.onSuccess</code>.
              </span>
            </span>
            <button
              type="button"
              onClick={() => setPaidOrder(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Clean 3-Column Product Showcase */}
        <section className="grid gap-5 md:grid-cols-3">
          {PRODUCTS.map((product) => {
            const Icon =
              product.icon === 'sample'
                ? Sparkles
                : product.icon === 'roast'
                  ? Flame
                  : Package;
            const visualTint =
              product.tone === 'emerald'
                ? 'bg-[#f1f9f5] text-[var(--brand)]'
                : product.tone === 'warm'
                  ? 'bg-[#fbf7ef] text-[#9a6700]'
                  : 'bg-[#f4f6f5] text-[var(--ink)]';
            const badgeStyle =
              product.tone === 'emerald'
                ? 'bg-[#e7f5ee] text-[var(--brand)]'
                : product.tone === 'warm'
                  ? 'bg-[#fef6e4] text-[#9a6700]'
                  : 'bg-[#f2f4f3] text-[#525c59]';

            return (
              <article
                key={product.id}
                className="group flex flex-col justify-between overflow-hidden rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#d5dcd8] hover:shadow-[0_10px_28px_rgba(17,21,20,0.06)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl ${visualTint}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.85} />
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badgeStyle}`}
                    >
                      {product.badge}
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    {product.name}
                  </h2>
                  <p className="mt-0.5 font-mono text-[11.5px] font-medium text-[#737e7a]">
                    {product.weight}
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#626d69]">
                    {product.tagline}
                  </p>
                </div>

                <div className="mt-6 space-y-4 border-t border-[#f0f2f1] pt-4">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] font-medium text-[#737e7a]">Price</p>
                      <p className="tnum font-mono text-[11.5px] text-[#737e7a]">
                        {product.approxUsdt}
                      </p>
                    </div>
                    <span className="tnum font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                      ₦{product.priceNgn.toLocaleString('en-NG')}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === product.id}
                    onClick={() => void launchCheckout(product)}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_rgba(17,21,20,0.12)] transition-colors hover:bg-[#232a27] disabled:opacity-55"
                  >
                    {busyId === product.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Opening checkout…
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-4 w-4" /> Pay with TillFX
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Clean 2-Line Embed Snippet Card */}
        <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--ink)]">
                <Code2 className="h-4 w-4 text-[var(--brand)]" /> 2-Line Storefront Integration
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6d7774]">
                Drop these two lines into any HTML page, Shopify theme, or WordPress site to accept
                Nigerian bank transfers, Celo <code className="font-mono text-[var(--ink)]">cNGN</code> /{' '}
                <code className="font-mono text-[var(--ink)]">USDT</code>, and autonomous AI agent payments.
              </p>
            </div>
            <button
              type="button"
              onClick={copySnippet}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
            >
              {copiedSnippet ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--brand)]" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#737e7a]" /> Copy HTML embed
                </>
              )}
            </button>
          </div>

          <pre className="mt-4 whitespace-pre-wrap break-words rounded-2xl border border-[#232c28] bg-[#0e1311] p-5 font-mono text-xs leading-relaxed text-[#86efac]">
            {snippet}
          </pre>
        </section>
      </main>
    </>
  );
}
