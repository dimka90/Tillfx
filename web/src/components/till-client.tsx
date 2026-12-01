'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  QrCode,
  RefreshCw,
  Store,
} from 'lucide-react';
import { celoscanTxUrl, formatMinorUnits } from '@/lib/celo';

interface Shop {
  id: string;
  slug: string;
  name: string;
  payoutAddress: string;
  settlementCurrency: 'USDT' | 'CNGN';
  paused: boolean;
}

interface OrderRecord {
  id: string;
  shopId: string;
  reference: string;
  description: string;
  amountNgnMinor: string;
  amountUsdtMinor: string;
  paymentMethod: string;
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed';
  txHash: string | null;
  createdAt: string;
}

const PRESETS = [1500, 5000, 15000, 50000];

export function TillClient() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('demo-roasters');
  const [amountNgn, setAmountNgn] = useState<string>('1500');
  const [description, setDescription] = useState<string>('Counter sale');

  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [activeCheckoutUrl, setActiveCheckoutUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [shopsRes, ordersRes] = await Promise.all([
        fetch('/api/shops').then((r) => r.json()),
        fetch('/api/orders').then((r) => r.json()),
      ]);
      const list: Shop[] = shopsRes.shops ?? [];
      setShops(list);
      if (list.length > 0) {
        setSelectedSlug((prev) =>
          list.some((s) => s.slug === prev) ? prev : list[0].slug,
        );
      }
      setOrders((ordersRes.orders ?? []).slice(0, 12));
    } catch {
      // keep existing state on transient error
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Poll active order until paid
  useEffect(() => {
    if (!activeOrder || activeOrder.status === 'paid' || activeOrder.status === 'swept') {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${activeOrder.id}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data.order) {
          setActiveOrder(data.order);
          if (data.order.status === 'paid' || data.order.status === 'swept') {
            void loadData();
          }
        }
      } catch {
        // ignore transient poll failure
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [activeOrder, loadData]);

  async function handleGenerateQr(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopSlug: selectedSlug || 'demo-roasters',
          amountNgn: Number(amountNgn),
          description: description.trim() || 'Counter sale',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not create till order');

      const checkoutUrl: string = data.checkoutUrl;
      const qr = await QRCode.toDataURL(checkoutUrl, {
        width: 260,
        margin: 2,
        color: { dark: '#0b1014', light: '#ffffff' },
      });

      setActiveOrder(data.order);
      setActiveCheckoutUrl(checkoutUrl);
      setQrDataUrl(qr);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR');
    } finally {
      setBusy(false);
    }
  }

  function copyLink() {
    if (!activeCheckoutUrl) return;
    void navigator.clipboard.writeText(activeCheckoutUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const activePaid = activeOrder?.status === 'paid' || activeOrder?.status === 'swept';

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent)]">
            Point-of-Sale Terminal
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">In-Person QR Shop Till</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ring up any sale in Naira. Customers scan to pay with{' '}
            <strong className="text-white">cNGN</strong>,{' '}
            <strong className="text-white">USD₮</strong>,{' '}
            <strong className="text-white">Nigerian Bank Transfer (Switch)</strong>, or{' '}
            <strong className="text-white">AI Agent x402</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-white hover:border-[var(--accent)]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--accent)]" /> Refresh Orders
        </button>
      </div>

      <section className="grid gap-6 lg:grid-cols-2">
        {/* Keypad / Form */}
        <form
          onSubmit={handleGenerateQr}
          className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Store className="h-4 w-4 text-[var(--accent)]" /> Ring Up Sale
            </h2>
            <span className="font-mono text-xs text-[var(--muted)]">Live Textile FX Quote</span>
          </div>

          <label className="text-xs text-[var(--muted)]">
            Merchant Shop
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--accent)]"
            >
              {shops.length === 0 ? (
                <option value="demo-roasters">Demo Roasters (Auto-provisioned)</option>
              ) : (
                shops.map((s) => (
                  <option key={s.id} value={s.slug}>
                    {s.name} ({s.settlementCurrency})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="text-xs text-[var(--muted)]">
            Amount in Naira (₦ / cNGN)
            <input
              required
              type="number"
              min="100"
              step="100"
              value={amountNgn}
              onChange={(e) => setAmountNgn(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-mono text-2xl font-bold text-white outline-none focus:border-[var(--accent)]"
            />
          </label>

          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmountNgn(String(val))}
                className="cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--bg)] py-1.5 font-mono text-xs text-white hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                ₦{val.toLocaleString('en-NG')}
              </button>
            ))}
          </div>

          <label className="text-xs text-[var(--muted)]">
            Item / Description
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2x Espresso & Croissant"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--accent)]"
            />
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-auto flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
          >
            <QrCode className="h-4 w-4" />
            {busy ? 'Quoting Live Textile FX & Building QR…' : 'Generate Customer QR Code'}
          </button>
        </form>

        {/* Active Customer QR Display */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          {activeOrder && qrDataUrl ? (
            <div className="w-full max-w-sm space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[var(--muted)]">#{activeOrder.reference}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    activePaid
                      ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                      : 'bg-[var(--warn)]/15 text-[var(--warn)]'
                  }`}
                >
                  {activePaid ? 'PAID ✓' : 'WAITING FOR PAYMENT…'}
                </span>
              </div>

              {activePaid ? (
                <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] p-6">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--accent)]" />
                  <p className="mt-3 text-lg font-bold text-white">Payment Received!</p>
                  <p className="mt-1 font-mono text-xs text-[var(--accent)]">
                    ₦{formatMinorUnits(activeOrder.amountNgnMinor)} settled via{' '}
                    {activeOrder.paymentMethod.replace('_', ' ')}
                  </p>
                  {activeOrder.txHash && (
                    <a
                      href={celoscanTxUrl(activeOrder.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1 font-mono text-xs text-white underline"
                    >
                      Verify on Celoscan <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="inline-block rounded-2xl bg-white p-3 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`QR code for order ${activeOrder.reference}`}
                    className="h-56 w-56"
                  />
                </div>
              )}

              <div>
                <p className="font-mono text-2xl font-bold text-white">
                  ₦{Number(formatMinorUnits(activeOrder.amountNgnMinor)).toLocaleString('en-NG')}
                </p>
                <p className="font-mono text-xs text-[var(--accent)]">
                  ≈ {formatMinorUnits(activeOrder.amountUsdtMinor)} USD₮ · {activeOrder.description}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={copyLink}
                  className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-white hover:border-[var(--accent)]"
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {copied ? 'Copied Pay Link!' : 'Copy Pay Link'}
                </button>
                <Link
                  href={`/pay/${activeOrder.id}`}
                  className="flex items-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90"
                >
                  Open Hosted Checkout <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="max-w-xs space-y-2 text-[var(--muted)]">
              <QrCode className="mx-auto h-12 w-12 opacity-40" />
              <p className="text-sm font-semibold text-white">Ready for Next Customer</p>
              <p className="text-xs">
                Enter an amount on the left to generate a live Celo / Switch / x402 payment QR code.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Recent Till Orders */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 className="text-base font-semibold">Recent Checkout Orders ({orders.length})</h2>
        {orders.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No checkout orders yet. Ring up a sale above or test the Demo Shop.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-white">#{ord.reference}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        ord.status === 'paid' || ord.status === 'swept'
                          ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                          : 'bg-white/10 text-[var(--muted)]'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--muted)]">{ord.description}</p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right font-mono">
                    <p className="font-semibold text-white">
                      ₦{Number(formatMinorUnits(ord.amountNgnMinor)).toLocaleString('en-NG')}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {formatMinorUnits(ord.amountUsdtMinor)} USD₮
                    </p>
                  </div>
                  <Link
                    href={`/pay/${ord.id}`}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                  >
                    Open →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
