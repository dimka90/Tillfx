'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  QrCode,
  RefreshCw,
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

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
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
      setOrders((ordersRes.orders ?? []).slice(0, 8));
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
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
      if (!res.ok) throw new Error(data.error ?? 'Could not create checkout');

      const checkoutUrl: string = data.checkoutUrl;
      const qr = await QRCode.toDataURL(checkoutUrl, {
        width: 240,
        margin: 2,
        color: { dark: '#111514', light: '#ffffff' },
      });

      setActiveOrder(data.order);
      setActiveCheckoutUrl(checkoutUrl);
      setQrDataUrl(qr);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create checkout');
    } finally {
      setBusy(false);
    }
  }

  function copyLink() {
    if (!activeCheckoutUrl) return;
    void navigator.clipboard.writeText(activeCheckoutUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const activePaid = activeOrder?.status === 'paid' || activeOrder?.status === 'swept';
  const numericAmount = Number(amountNgn) > 0 ? Number(amountNgn) : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
          Checkout
        </h1>
        <p className="mt-1 text-[13.5px] text-[#6d7774]">
          Ring up a sale and share a live QR code or pay link.
        </p>
      </div>

      {/* CARD 1: FOCUSED CHARGE OR ACTIVE QR */}
      {activeOrder && qrDataUrl ? (
        <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 text-center shadow-[0_2px_14px_rgba(17,21,20,0.03)] sm:p-7">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveOrder(null);
                setQrDataUrl('');
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#525c59] hover:text-[var(--ink)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> New sale
            </button>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                activePaid
                  ? 'bg-[#e7f5ee] text-[var(--brand)]'
                  : 'bg-[#fef6e7] text-[var(--warn)]'
              }`}
            >
              {activePaid ? 'Paid' : 'Waiting for payment…'}
            </span>
          </div>

          <div className="mt-6">
            {activePaid ? (
              <div className="mx-auto max-w-xs rounded-2xl bg-[#eef8f3] p-6">
                <CheckCircle2 className="mx-auto h-11 w-11 text-[var(--brand)]" />
                <p className="mt-3 font-display text-lg font-bold text-[var(--ink)]">
                  Payment received
                </p>
                <p className="mt-1 text-xs text-[#525c59]">
                  Settled via {activeOrder.paymentMethod.replace('_', ' ')}
                </p>
                {activeOrder.txHash && (
                  <a
                    href={celoscanTxUrl(activeOrder.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--brand)] hover:underline"
                  >
                    View receipt <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ) : (
              <div className="inline-block rounded-2xl border border-[#eff2f0] bg-white p-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR code for order ${activeOrder.reference}`}
                  className="h-52 w-52"
                />
              </div>
            )}

            <p className="tnum mt-5 font-display text-[36px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
              ₦{Number(formatMinorUnits(activeOrder.amountNgnMinor)).toLocaleString('en-NG')}
            </p>
            <p className="tnum mt-1.5 text-[13px] text-[#6d7774]">
              ≈ {formatMinorUnits(activeOrder.amountUsdtMinor)} USDT · {activeOrder.description}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e0e4e2] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--brand)]" /> Copied link
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#737e7a]" /> Copy pay link
                  </>
                )}
              </button>
              <Link
                href={`/pay/${activeOrder.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand)]"
              >
                Open checkout <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleGenerateQr}
          className="space-y-5 rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)] sm:p-7"
        >
          {/* Amount Field */}
          <div>
            <label htmlFor="till-amount" className="block text-xs font-medium text-[#525c59]">
              Amount (Naira)
            </label>
            <div className="mt-2 flex items-center gap-2 rounded-2xl border border-[#e0e4e2] bg-[#fafbfa] px-4 py-3 focus-within:border-[var(--brand)] focus-within:bg-white">
              <span className="font-display text-3xl font-bold text-[#8a9490]">₦</span>
              <input
                id="till-amount"
                required
                type="number"
                min="100"
                step="100"
                value={amountNgn}
                onChange={(e) => setAmountNgn(e.target.value)}
                className="tnum w-full bg-transparent font-display text-[36px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)] outline-none"
              />
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {PRESETS.map((val) => {
                const selected = amountNgn === String(val);
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmountNgn(String(val))}
                    className={`tnum cursor-pointer rounded-xl py-2 font-mono text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-[var(--ink)] text-white'
                        : 'bg-[#f4f6f5] text-[#525c59] hover:bg-[#e9eeec] hover:text-[var(--ink)]'
                    }`}
                  >
                    ₦{val.toLocaleString('en-NG')}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note & Shop */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="till-note" className="block text-xs font-medium text-[#525c59]">
                Item or note
              </label>
              <input
                id="till-note"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. 2x Espresso"
                className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              />
            </div>

            <div>
              <label htmlFor="till-shop" className="block text-xs font-medium text-[#525c59]">
                Shop
              </label>
              <select
                id="till-shop"
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              >
                {shops.length === 0 ? (
                  <option value="demo-roasters">Demo Roasters</option>
                ) : (
                  shops.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || numericAmount < 100}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
          >
            <QrCode className="h-4 w-4" />
            {busy
              ? 'Creating checkout…'
              : `Charge ₦${numericAmount.toLocaleString('en-NG')}`}
          </button>
        </form>
      )}

      {/* CARD 2: QUIET RECENT SALES (Matches Dashboard Recent Activity) */}
      <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
        <div className="flex items-center justify-between">
          <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Recent sales</h2>
          <button
            type="button"
            onClick={() => void loadData()}
            aria-label="Refresh sales"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#6d7774] hover:bg-[#f4f6f5] hover:text-[var(--ink)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[var(--brand)]' : ''}`} />
            Refresh
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-7 text-center">
            <p className="text-[13.5px] font-medium text-[var(--ink)]">No sales yet</p>
            <p className="mt-1 text-xs text-[#737e7a]">
              Enter an amount above to generate your first customer QR code.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-1">
            {orders.map((ord) => {
              const paid = ord.status === 'paid' || ord.status === 'swept';
              return (
                <Link
                  key={ord.id}
                  href={`/pay/${ord.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-[#f6f7f6]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                        paid
                          ? 'bg-[#e7f5ee] text-[var(--brand)]'
                          : 'bg-[#f3f5f4] text-[#6d7774]'
                      }`}
                    >
                      <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                        {ord.description}
                      </p>
                      <p className="mt-0.5 font-mono text-[11.5px] text-[#737e7a]">
                        #{ord.reference} · {paid ? 'Paid' : 'Pending'}
                      </p>
                    </div>
                  </div>

                  <div className="tnum shrink-0 text-right">
                    <p className="font-mono text-[13.5px] font-semibold text-[var(--ink)]">
                      ₦{Number(formatMinorUnits(ord.amountNgnMinor)).toLocaleString('en-NG')}
                    </p>
                    <p className="font-mono text-[11px] text-[#737e7a]">
                      {formatMinorUnits(ord.amountUsdtMinor)} USDT
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
