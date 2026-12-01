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
    badge: '≈ $1.03 USD₮ · Best for Live Test',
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

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">
        {/* Storefront Banner */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--warn)]/15 text-[var(--warn)]">
                <Coffee className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-white">Lagos Craft Roasters</h1>
                  <span className="rounded-full border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--accent)]">
                    3rd-Party Storefront Demo
                  </span>
                </div>
                <p className="text-sm text-[var(--muted)]">
                  Powered by TillFX&apos;s 2-line <code className="text-white">checkout.js</code>{' '}
                  embed — click any product to launch the live multi-rail Celo + Switch + x402 modal.
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-[var(--muted)]">
              checkout.js:{' '}
              <strong className={sdkReady ? 'text-[var(--accent)]' : 'text-[var(--warn)]'}>
                {sdkReady ? 'loaded ✓' : 'loading…'}
              </strong>
            </span>
          </div>
        </section>

        {paidOrder && (
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-5 py-4 text-sm text-[var(--accent)]">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              <strong>Storefront callback received!</strong> Order{' '}
              <code className="text-white">{paidOrder.reference || 'paid'}</code> verified via{' '}
              <code>TillFX.checkout.onSuccess</code>.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        {/* Product Grid */}
        <section className="grid gap-5 md:grid-cols-3">
          {PRODUCTS.map((product) => (
            <div
              key={product.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg)] px-2.5 py-1 font-mono text-[10px] text-[var(--accent)]">
                  <Sparkles className="h-3 w-3" /> {product.badge}
                </span>
                <h2 className="mt-3 text-lg font-semibold text-white">{product.name}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  {product.tagline}
                </p>
              </div>

              <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[var(--muted)]">Price</span>
                  <span className="font-mono text-xl font-bold text-white">
                    ₦{product.priceNgn.toLocaleString('en-NG')}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === product.id}
                  onClick={() => void launchCheckout(product)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {busyId === product.id ? 'Opening TillFX Modal…' : 'Pay with TillFX'}
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* Copy-Paste 2-Line Embed Snippet */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Code2 className="h-4 w-4 text-[var(--accent)]" /> 2-Line Storefront Integration
            </h2>
            <button
              type="button"
              onClick={copySnippet}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-white hover:border-[var(--accent)]"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
              {copiedSnippet ? 'Copied Snippet!' : 'Copy HTML Embed'}
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Drop these two lines into any HTML page, Shopify theme, or WordPress store to accept
            Nigerian Bank Transfers, Celo <code className="text-white">cNGN</code> /{' '}
            <code className="text-white">USD₮</code>, and autonomous AI agent{' '}
            <code className="text-white">x402</code> payments with zero backend code.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs text-[var(--accent)]">
            {snippet}
          </pre>
        </section>
      </main>
    </>
  );
}
