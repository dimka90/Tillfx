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
        color: { dark: '#03201a', light: '#ffffff' },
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
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--brand)]">
            Point-of-Sale Terminal
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            In-Person QR Shop Till
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ring up any sale in Naira. Customers scan to pay with{' '}
            <strong className="text-[var(--ink)]">Nigerian Bank Transfer</strong>,{' '}
            <strong className="text-[var(--ink)]">cNGN</strong>,{' '}
            <strong className="text-[var(--ink)]">USD₮</strong>, or{' '}
            <strong className="text-[var(--ink)]">AI Agent x402</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--brand)]" /> Refresh Orders
        </button>
      </div>

      <section className="grid gap-6 lg:grid-cols-2">
        {/* Keypad / Form */}
        <form
          onSubmit={handleGenerateQr}
          className="flex flex-col gap-4 rounded-[28px] border border-[var(--border)] bg-white p-6 sm:p-7"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[var(--ink)]">
              <Store className="h-4 w-4 text-[var(--brand)]" /> Ring Up Sale
            </h2>
            <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
              Live Textile FX
            </span>
          </div>

          <label className="text-xs font-semibold text-[var(--ink)]">
            Merchant Shop
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm font-medium text-[var(--ink)] outline-none focus:border-[var(--brand)]"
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

          <label className="text-xs font-semibold text-[var(--ink)]">
            Amount in Naira (₦ / cNGN)
            <input
              required
              type="number"
              min="100"
              step="100"
              value={amountNgn}
              onChange={(e) => setAmountNgn(e.target.value)}
              className="tnum mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--panel)]/40 px-4 py-3.5 font-display text-3xl font-extrabold text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:bg-white"
            />
          </label>

          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmountNgn(String(val))}
                className="tnum cursor-pointer rounded-full border border-[var(--border)] bg-[var(--panel)] py-1.5 font-mono text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
              >
                ₦{val.toLocaleString('en-NG')}
              </button>
            ))}
          </div>

          <label className="text-xs font-semibold text-[var(--ink)]">
            Item / Description
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2x Espresso & Croissant"
              className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
            />
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-auto flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--forest)] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[var(--brand)] disabled:opacity-50"
          >
            <QrCode className="h-4 w-4" />
            {busy ? 'Quoting Live Textile FX & Building QR…' : 'Generate Customer QR Code'}
          </button>
        </form>

        {/* Active Customer QR Display */}
        <div className="flex flex-col items-center justify-center rounded-[28px] border border-[var(--border)] bg-white p-6 text-center sm:p-7">
          {activeOrder && qrDataUrl ? (
            <div className="w-full max-w-sm space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[var(--muted)]">#{activeOrder.reference}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    activePaid
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'bg-[var(--warn-soft)] text-[var(--warn)]'
                  }`}
                >
                  {activePaid ? 'PAID ✓' : 'WAITING FOR PAYMENT…'}
                </span>
              </div>

              {activePaid ? (
                <div className="rounded-2xl border border-[#b7e2d1] bg-[var(--brand-soft)] p-6">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--brand)]" />
                  <p className="mt-3 font-display text-lg font-bold text-[var(--ink)]">
                    Payment Received!
                  </p>
                  <p className="tnum mt-1 font-mono text-xs text-[var(--brand-hover)]">
                    ₦{formatMinorUnits(activeOrder.amountNgnMinor)} settled via{' '}
                    {activeOrder.paymentMethod.replace('_', ' ')}
                  </p>
                  {activeOrder.txHash && (
                    <a
                      href={celoscanTxUrl(activeOrder.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--ink)] underline"
                    >
                      Verify on Celoscan <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="inline-block rounded-3xl border border-[var(--border)] bg-white p-4 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`QR code for order ${activeOrder.reference}`}
                    className="h-56 w-56"
                  />
                </div>
              )}

              <div>
                <p className="tnum font-display text-3xl font-extrabold text-[var(--ink)]">
                  ₦{Number(formatMinorUnits(activeOrder.amountNgnMinor)).toLocaleString('en-NG')}
                </p>
                <p className="tnum font-mono text-xs font-semibold text-[var(--brand)]">
                  ≈ {formatMinorUnits(activeOrder.amountUsdtMinor)} USD₮ · {activeOrder.description}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
                  {copied ? 'Copied Pay Link!' : 'Copy Pay Link'}
                </button>
                <Link
                  href={`/pay/${activeOrder.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--forest)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand)]"
                >
                  Open Hosted Checkout <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="max-w-xs space-y-2.5 text-[var(--muted)]">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--panel)] text-[var(--brand)]">
                <QrCode className="h-7 w-7" />
              </span>
              <p className="font-display text-lg font-bold text-[var(--ink)]">
                Ready for Next Customer
              </p>
              <p className="text-xs leading-relaxed">
                Enter an amount on the left to generate a live Celo / Switch / x402 payment QR code.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Recent Till Orders */}
      <section className="rounded-[28px] border border-[var(--border)] bg-white p-6">
        <h2 className="font-display text-lg font-bold text-[var(--ink)]">
          Recent Checkout Orders ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No checkout orders yet. Ring up a sale above or test the Demo Shop.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)]">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[var(--ink)]">
                      #{ord.reference}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        ord.status === 'paid' || ord.status === 'swept'
                          ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'bg-[var(--panel)] text-[var(--muted)]'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--muted)]">{ord.description}</p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="tnum text-right font-mono">
                    <p className="font-semibold text-[var(--ink)]">
                      ₦{Number(formatMinorUnits(ord.amountNgnMinor)).toLocaleString('en-NG')}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {formatMinorUnits(ord.amountUsdtMinor)} USD₮
                    </p>
                  </div>
                  <Link
                    href={`/pay/${ord.id}`}
                    className="rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 font-semibold text-[var(--brand)] hover:border-[var(--brand)]"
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
