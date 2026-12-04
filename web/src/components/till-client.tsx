'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed' | 'expired' | 'cancelled';
  txHash: string | null;
  createdAt: string;
}

const PRESETS = [
  { value: 1500, label: '₦1.5k' },
  { value: 5000, label: '₦5k' },
  { value: 15000, label: '₦15k' },
  { value: 50000, label: '₦50k' },
];

const ORDER_TTL_MS = 30 * 60 * 1000;

function formatUsdt2(minor: string): string {
  const n = Number(formatMinorUnits(minor));
  if (!Number.isFinite(n)) return '$0.00';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getOrderStateDisplay(ord: OrderRecord, nowMs: number) {
  if (ord.status === 'paid' || ord.status === 'swept') {
    return {
      kind: 'paid' as const,
      label: 'Paid',
      dotClass: 'bg-[var(--brand)]',
    };
  }
  if (ord.status === 'cancelled') {
    return {
      kind: 'closed' as const,
      label: 'Cancelled',
      dotClass: 'bg-[#a3aba7]',
    };
  }
  const createdMs = Date.parse(ord.createdAt);
  const remainingMs = Number.isNaN(createdMs) ? ORDER_TTL_MS : createdMs + ORDER_TTL_MS - nowMs;
  if (ord.status === 'expired' || remainingMs <= 0) {
    return {
      kind: 'closed' as const,
      label: 'Expired',
      dotClass: 'bg-[var(--danger)]',
    };
  }
  const minsLeft = Math.max(1, Math.ceil(remainingMs / 60_000));
  return {
    kind: 'pending' as const,
    label: `Pending · ${minsLeft}m left`,
    dotClass: 'bg-[#d9a23b]',
  };
}

export function TillClient() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('demo-roasters');
  const [shopMenuOpen, setShopMenuOpen] = useState(false);
  const [amountNgn, setAmountNgn] = useState<string>('1500');
  const [description, setDescription] = useState<string>('Counter sale');
  const [ngnPerUsdt, setNgnPerUsdt] = useState<number | null>(null);

  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [activeCheckoutUrl, setActiveCheckoutUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [salesPage, setSalesPage] = useState(1);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shopMenuRef = useRef<HTMLDivElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [shopsRes, ordersRes, fxRes] = await Promise.all([
        fetch('/api/shops').then((r) => r.json()),
        fetch('/api/orders').then((r) => r.json()),
        fetch('/api/fx/preview?direction=cngn_to_usdt&amount=1500')
          .then((r) => r.json())
          .catch(() => null),
      ]);
      const list: Shop[] = shopsRes.shops ?? [];
      setShops(list);
      if (list.length > 0) {
        setSelectedSlug((prev) =>
          list.some((s) => s.slug === prev) ? prev : list[0].slug,
        );
      }
      setOrders((ordersRes.orders ?? []).slice(0, 30));
      if (fxRes?.ngnPerUsdt) {
        setNgnPerUsdt(Number(fxRes.ngnPerUsdt));
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [loadData]);

  async function handleCancelSale(orderId: string) {
    setCancellingId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, { method: 'DELETE' });
      if (res.ok) {
        if (activeOrder?.id === orderId) {
          setActiveOrder(null);
          setQrDataUrl('');
        }
        await loadData();
      }
    } finally {
      setCancellingId(null);
    }
  }

  useEffect(() => {
    if (!shopMenuOpen) return;
    function onDown(e: MouseEvent) {
      if (shopMenuRef.current && !shopMenuRef.current.contains(e.target as Node)) {
        setShopMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [shopMenuOpen]);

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
  const activeShop = shops.find((s) => s.slug === selectedSlug) ?? shops[0] ?? null;
  const estimatedUsdt =
    ngnPerUsdt && numericAmount > 0 ? numericAmount / ngnPerUsdt : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
            Checkout
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6d7774]">
            Ring up a sale and share a live QR code or payment link.
          </p>
        </div>

        {/* Clean custom shop pill (dropdown only when user has 2+ shops) */}
        <div ref={shopMenuRef} className="relative">
          {shops.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setShopMenuOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e4e8e6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] shadow-[0_1px_3px_rgba(17,21,20,0.04)] transition-colors hover:border-[var(--brand)]"
              >
                <Store className="h-3.5 w-3.5 text-[var(--brand)]" />
                <span>{activeShop?.name ?? 'Select shop'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#737e7a] transition-transform ${shopMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {shopMenuOpen && (
                <div className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-2xl border border-[#e2e7e4] bg-white p-1.5 shadow-[0_14px_38px_rgba(17,21,20,0.12)]">
                  {shops.map((s) => {
                    const selected = s.slug === selectedSlug;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSlug(s.slug);
                          setShopMenuOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-[#eef8f3] font-semibold text-[var(--brand-hover)]'
                            : 'text-[var(--ink)] hover:bg-[#f6f7f6]'
                        }`}
                      >
                        <span className="truncate">{s.name}</span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6eae8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#525c59]">
              <Store className="h-3.5 w-3.5 text-[var(--brand)]" />
              {activeShop?.name ?? 'Demo Roasters'}
            </span>
          )}
        </div>
      </div>

      {/* CARD 1: FOCUSED CHARGE SURFACE OR ACTIVE QR */}
      {activeOrder && qrDataUrl ? (
        <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 text-center shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7">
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
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
                activePaid
                  ? 'bg-[#e7f5ee] text-[var(--brand)]'
                  : 'bg-[#fef6e7] text-[var(--warn)]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activePaid ? 'bg-[var(--brand)]' : 'animate-pulse bg-[var(--warn)]'
                }`}
              />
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
              <div className="inline-block rounded-2xl border border-[#edf1ef] bg-white p-3.5 shadow-[0_4px_16px_rgba(17,21,20,0.04)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR code for order ${activeOrder.reference}`}
                  className="h-52 w-52"
                />
              </div>
            )}

            <p className="tnum mt-5 font-display text-[38px] font-bold leading-none tracking-[-0.035em] text-[var(--ink)]">
              ₦{Number(formatMinorUnits(activeOrder.amountNgnMinor)).toLocaleString('en-NG')}
            </p>
            <p className="tnum mt-1.5 text-[13px] text-[#6d7774]">
              ≈ {formatUsdt2(activeOrder.amountUsdtMinor)} USDT · {activeOrder.description}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e0e4e2] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27]"
              >
                Open checkout <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleGenerateQr}
          className="space-y-5 rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7"
        >
          {/* UNIFIED TWO-HALF CHARGE SURFACE (Matches Bank Card Pixel-for-Pixel) */}
          <div className="overflow-hidden rounded-[18px] border border-[#e6eae8] bg-[#f8faf9]">
            {/* Top Half — Customer Pays Naira */}
            <div className="bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label htmlFor="till-amount" className="font-medium text-[#697370]">
                  Customer pays
                </label>
                <div className="flex items-center gap-1.5">
                  {PRESETS.map((p) => {
                    const selected = amountNgn === String(p.value);
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setAmountNgn(String(p.value))}
                        className={`tnum cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-all ${
                          selected
                            ? 'bg-[var(--ink)] text-white'
                            : 'bg-[#f4f6f5] text-[#626d69] hover:text-[var(--ink)]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold text-[#9aa3a0]">₦</span>
                  <input
                    id="till-amount"
                    required
                    type="number"
                    min="100"
                    step="100"
                    value={amountNgn}
                    onChange={(e) => setAmountNgn(e.target.value)}
                    className="tnum w-full bg-transparent font-display text-[38px] font-bold leading-none tracking-[-0.035em] text-[var(--ink)] outline-none"
                  />
                </div>
                <span className="rounded-full bg-[#f4f6f5] px-3 py-1.5 font-mono text-xs font-bold text-[var(--ink)]">
                  NGN
                </span>
              </div>
            </div>

            {/* Seam Live Rate Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#edf1ef] bg-[#f7f9f8] px-5 py-2 text-[11.5px]">
              <span className="inline-flex items-center gap-2 text-[#697370]">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[var(--brand)] shadow-2xs ring-1 ring-[#e2e7e4]">
                  <ArrowDown className="h-3 w-3" />
                </span>
                {ngnPerUsdt ? (
                  <span className="tnum font-mono">
                    1 USDT = <strong className="font-semibold text-[var(--ink)]">₦{ngnPerUsdt.toFixed(2)}</strong>
                  </span>
                ) : (
                  <span>Live Textile FX quote</span>
                )}
              </span>
              <span className="text-[11px] text-[#697370]">Bank transfer · Celo wallet · x402</span>
            </div>

            {/* Bottom Half — Treasury Receives */}
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <p className="text-xs font-medium text-[#697370]">You keep in treasury</p>
                <p className="tnum mt-1 font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                  {estimatedUsdt ? `$${estimatedUsdt.toFixed(2)}` : '—'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1.5 font-mono text-xs font-bold text-[var(--brand)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                {activeShop?.settlementCurrency ?? 'USDT'}
              </span>
            </div>
          </div>

          {/* Clean Full-Width Note Input */}
          <div>
            <label htmlFor="till-note" className="block text-xs font-medium text-[#525c59]">
              Item or note
            </label>
            <input
              id="till-note"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 2x Espresso & Croissant"
              className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-4 py-2.5 text-sm text-[var(--ink)] transition-all outline-none focus:border-[var(--ink)] focus:ring-2 focus:ring-[var(--ink)]/8"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || numericAmount < 100}
            className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-all hover:bg-[#232a27] disabled:cursor-not-allowed disabled:bg-[#cfd6d3] disabled:shadow-none"
          >
            <QrCode className="h-4 w-4" />
            <span>
              {busy
                ? 'Creating checkout…'
                : `Charge ₦${numericAmount.toLocaleString('en-NG')}`}
            </span>
            {!busy && (
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>
        </form>
      )}

      {/* CARD 2: CLEAN PAGINATED RECENT SALES (3 per page — fits cleanly in viewport) */}
      {(() => {
        const pageSize = 3;
        const totalPages = Math.max(1, Math.ceil(orders.length / pageSize));
        const safePage = Math.min(salesPage, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        const visibleOrders = orders.slice(startIdx, startIdx + pageSize);

        return (
          <section className="rounded-[22px] border border-[#eaeceb] bg-white p-5 sm:p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Recent sales</h2>
              <button
                type="button"
                onClick={() => void loadData()}
                aria-label="Refresh sales"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[#6d7774] transition-colors hover:bg-[#f4f6f5] hover:text-[var(--ink)]"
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
              <>
                <div className="mt-3 divide-y divide-[#f2f4f3]">
                  {visibleOrders.map((ord) => {
                    const state = getOrderStateDisplay(ord, nowMs);
                    const paid = state.kind === 'paid';
                    const closed = state.kind === 'closed';
                    return (
                      <div
                        key={ord.id}
                        className={`group flex items-center justify-between gap-2 rounded-xl px-2 py-3 transition-colors hover:bg-[#f7f9f8] ${
                          closed ? 'opacity-65' : ''
                        }`}
                      >
                        <Link
                          href={`/pay/${ord.id}`}
                          className="flex min-w-0 flex-1 items-center justify-between gap-3"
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
                              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#737e7a]">
                                <span className={`h-1.5 w-1.5 rounded-full ${state.dotClass}`} />
                                <span>{state.label}</span>
                                <span>·</span>
                                <span className="font-mono text-[11px]">#{ord.reference}</span>
                              </p>
                            </div>
                          </div>

                          <div className="tnum shrink-0 text-right">
                            <p className="font-mono text-[13.5px] font-semibold text-[var(--ink)]">
                              ₦{Number(formatMinorUnits(ord.amountNgnMinor)).toLocaleString('en-NG')}
                            </p>
                            <p className="font-mono text-[11.5px] text-[#737e7a]">
                              {formatUsdt2(ord.amountUsdtMinor)} USDT
                            </p>
                          </div>
                        </Link>

                        {state.kind === 'pending' ? (
                          <button
                            type="button"
                            disabled={cancellingId === ord.id}
                            onClick={() => void handleCancelSale(ord.id)}
                            className="ml-1 shrink-0 cursor-pointer rounded-lg border border-[#e0e4e2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#525c59] transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)] disabled:opacity-50"
                          >
                            {cancellingId === ord.id ? '…' : 'Cancel'}
                          </button>
                        ) : (
                          <Link
                            href={`/pay/${ord.id}`}
                            aria-label={`View sale ${ord.reference}`}
                            className="shrink-0 pl-1 text-[#b3bcb8] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>

                {totalPages > 1 && (
                  <div className="mt-3 flex items-center justify-between border-t border-[#f0f2f1] pt-3 text-xs text-[#6d7774]">
                    <span className="tnum">
                      Showing {startIdx + 1}–{Math.min(startIdx + pageSize, orders.length)} of{' '}
                      {orders.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setSalesPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous sales page"
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#e3e7e5] bg-white text-[var(--ink)] transition-colors hover:border-[#cfd6d3] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="tnum min-w-[44px] text-center font-mono text-[11.5px] font-medium text-[var(--ink)]">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setSalesPage((p) => Math.min(totalPages, p + 1))}
                        aria-label="Next sales page"
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#e3e7e5] bg-white text-[var(--ink)] transition-colors hover:border-[#cfd6d3] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })()}
    </div>
  );
}
