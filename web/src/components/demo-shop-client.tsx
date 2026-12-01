'use client';

import { useState } from 'react';
import Script from 'next/script';
import {
  CheckCircle2,
  Code2,
  Coffee,
  Copy,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';

interface Product {
  id: string;
  name: string;
  tagline: string;
  priceNgn: number;
  badge: string;
}

const PRODUCTS: Product[] = [
  {
    id: 'espresso-bag',
    name: 'Mambilla Single-Origin Sample (100g)',
    tagline: 'Light-cost live Celo Mainnet test item — roasted fresh in Lagos.',
    priceNgn: 1500,
    badge: '≈ $1.03 USD₮ · Live Test Item',
  },
  {
    id: 'abeokuta-roast',
    name: 'Abeokuta Dark Roast Beans (500g)',
    tagline: 'Rich cocoa & toasted hazelnut notes. Same-day Lagos dispatch.',
    priceNgn: 7500,
    badge: 'Merchant Favorite',
  },
  {
    id: 'office-coldbrew',
    name: 'Office Cold Brew Crate (12 Bottles)',
    tagline: 'Ready-to-drink cold brew for teams & studios across VI and Ikeja.',
    priceNgn: 18000,
    badge: 'Team Pack',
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

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://tillfx.app';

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
        description: product.name,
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
    setTimeout(() => setCopiedSnippet(false), 2000);
  }

  return (
    <>
      <Script
        src="/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setSdkReady(true)}
      />

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 sm:px-6">
        {/* Storefront Banner */}
        <section className="rounded-[28px] bg-[var(--forest)] p-7 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="grid h-13 w-13 place-items-center rounded-2xl bg-white/12 text-[var(--gold)]">
                <Coffee className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                    Lagos Craft Roasters
                  </h1>
                  <span className="rounded-full bg-white/12 px-3 py-0.5 font-mono text-[10px] font-semibold text-[var(--mint)]">
                    3rd-Party Storefront Demo
                  </span>
                </div>
                <p className="mt-1 text-sm text-white/75">
                  Powered by TillFX&apos;s 2-line <code className="text-[var(--mint)]">checkout.js</code>{' '}
                  embed — click any product to open the multi-rail checkout modal.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-xs text-white/80">
              checkout.js:{' '}
              <strong className={sdkReady ? 'text-[var(--mint)]' : 'text-[var(--gold)]'}>
                {sdkReady ? 'ready ✓' : 'loading…'}
              </strong>
            </span>
          </div>
        </section>

        {paidOrder && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#b7e2d1] bg-[var(--brand-soft)] px-5 py-4 text-sm font-medium text-[var(--brand-hover)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--brand)]" />
            <span>
              <strong>Storefront callback received!</strong> Order{' '}
              <code className="font-mono text-[var(--ink)]">{paidOrder.reference || 'paid'}</code>{' '}
              verified via <code>TillFX.checkout.onSuccess</code>.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        {/* Product Grid */}
        <section className="grid gap-5 md:grid-cols-3">
          {PRODUCTS.map((product) => (
            <div
              key={product.id}
              className="flex flex-col justify-between rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--brand)]">
                  <Sparkles className="h-3 w-3" /> {product.badge}
                </span>
                <h2 className="mt-3.5 font-display text-xl font-bold text-[var(--ink)]">
                  {product.name}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  {product.tagline}
                </p>
              </div>

              <div className="mt-6 space-y-3.5 border-t border-[var(--border)] pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-[var(--muted)]">Price</span>
                  <span className="tnum font-display text-2xl font-extrabold text-[var(--ink)]">
                    ₦{product.priceNgn.toLocaleString('en-NG')}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === product.id}
                  onClick={() => void launchCheckout(product)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand)] disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {busyId === product.id ? 'Opening TillFX Modal…' : 'Pay with TillFX'}
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* Copy-Paste 2-Line Embed Snippet */}
        <section className="rounded-[28px] border border-[var(--border)] bg-white p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[var(--ink)]">
              <Code2 className="h-4 w-4 text-[var(--brand)]" /> 2-Line Storefront Integration
            </h2>
            <button
              type="button"
              onClick={copySnippet}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
              {copiedSnippet ? 'Copied Snippet!' : 'Copy HTML Embed'}
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
            Drop these two lines into any HTML page, Shopify theme, or WordPress store to accept
            Nigerian Bank Transfers, Celo <code className="font-mono text-[var(--ink)]">cNGN</code>{' '}
            / <code className="font-mono text-[var(--ink)]">USD₮</code>, and autonomous AI agent{' '}
            <code className="font-mono text-[var(--ink)]">x402</code> payments with zero backend
            code.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-2xl bg-[var(--forest)] p-5 font-mono text-xs text-[var(--mint)]">
            {snippet}
          </pre>
        </section>
      </main>
    </>
  );
}
