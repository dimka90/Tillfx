'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { SwitchCashoutPanel } from '@/components/switch-cashout-panel';

interface MerchantProfile {
  id: string;
  email: string;
  businessName: string;
  walletAddress: string | null;
}

interface Shop {
  id: string;
  slug: string;
  name: string;
  payoutAddress: string;
  treasuryWallet: string;
  agentWallet: string;
  settlementCurrency: 'USDT' | 'CNGN';
  paused: boolean;
  registryTxHash: string | null;
}

interface Supplier {
  id: string;
  shopId: string;
  name: string;
  payoutAddress: string;
  maxAutoPayCngnMinor: string;
  active: boolean;
  billToken: string;
  registryTxHash: string | null;
}

interface AltanaSession {
  id: string;
  shopId: string;
  walletAddress: string;
  keyId: string | null;
  keyHash: string | null;
  status: 'active' | 'revoked' | 'expired' | 'simulated';
  weeklyUsdtCapMinor: string;
  weeklyCngnCapMinor: string;
  expiry: number;
  allowlist: string[];
  grantTxHash: string | null;
  revokeTxHash: string | null;
  createdAt: string;
}

interface AltanaState {
  walletConfigured: boolean;
  walletAddress: string | null;
  explorerUrl: string | null;
  balances: {
    celo: string;
    usdt: string;
    cngn: string;
    usdc: string;
  } | null;
  allowlist: string[];
  sessions: AltanaSession[];
}

type TabKey = 'overview' | 'shops' | 'guardrails' | 'cashout';

function fmtMinor(minor: string, suffix: string) {
  const num = Number(BigInt(minor)) / 1e6;
  return `${num.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${suffix}`;
}

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const TABS: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'shops', label: 'Shops & Suppliers', icon: Store },
  { key: 'guardrails', label: 'Altana Guardrails', icon: KeyRound },
  { key: 'cashout', label: 'Bank Cash-Out', icon: Building2 },
];

export function DashboardClient({ merchant }: { merchant: MerchantProfile }) {
  const [tab, setTab] = useState<TabKey>('overview');
  const [shops, setShops] = useState<Shop[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [altana, setAltana] = useState<AltanaState | null>(null);
  const [fxRate, setFxRate] = useState<{ usdtToCngn: number | null; cngnToUsdt: number | null }>({
    usdtToCngn: null,
    cngnToUsdt: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Forms — leave shopName blank when user hasn't set up a business yet
  const [shopName, setShopName] = useState('');
  const [shopPayout, setShopPayout] = useState(merchant.walletAddress || '');
  const [settlementCurrency, setSettlementCurrency] = useState<'USDT' | 'CNGN'>('USDT');

  const [supName, setSupName] = useState('');
  const [supWallet, setSupWallet] = useState('');
  const [supMaxCngn, setSupMaxCngn] = useState('15000');

  const [weeklyUsdtCap, setWeeklyUsdtCap] = useState('25');
  const [weeklyCngnCap, setWeeklyCngnCap] = useState('35000');
  const [durationDays, setDurationDays] = useState('7');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [shopsRes, altanaRes, fx1Res, fx2Res] = await Promise.all([
        fetch('/api/shops').then((r) => r.json()),
        fetch('/api/altana/session').then((r) => r.json()),
        fetch('/api/fx/preview?direction=usdt_to_cngn&amount=1').then((r) => r.json()).catch(() => null),
        fetch('/api/fx/preview?direction=cngn_to_usdt&amount=1500').then((r) => r.json()).catch(() => null),
      ]);

      const nextShops: Shop[] = shopsRes.shops ?? [];
      setShops(nextShops);
      setSuppliers(shopsRes.suppliers ?? []);
      setAltana(altanaRes);

      if (shopsRes.defaultAgentWallet && !shopPayout) {
        setShopPayout(shopsRes.defaultAgentWallet);
      }

      setSelectedShopId((prev) =>
        prev && nextShops.some((s) => s.id === prev) ? prev : (nextShops[0]?.id ?? ''),
      );

      setFxRate({
        usdtToCngn: fx1Res?.ngnPerUsdt ?? null,
        cngnToUsdt: fx2Res?.ngnPerUsdt ?? null,
      });
    } finally {
      setLoading(false);
    }
  }, [shopPayout]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeShop = shops.find((s) => s.id === selectedShopId) ?? null;
  const activeSuppliers = suppliers.filter((s) => s.shopId === activeShop?.id);
  const activeSessions = (altana?.sessions ?? []).filter(
    (s) => !activeShop || s.shopId === activeShop.id,
  );
  const liveSessionCount = activeSessions.filter((s) => s.status === 'active').length;

  async function handleCreateShop(e: FormEvent) {
    e.preventDefault();
    setBusy('create-shop');
    setNotice(null);
    try {
      const res = await fetch('/api/shops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shopName,
          payoutAddress: shopPayout,
          settlementCurrency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not create shop');
      setShopName('');
      setNotice({
        type: 'ok',
        text: data.shop.registryTxHash
          ? `Shop "${data.shop.name}" anchored on Celo Mainnet TillFXRegistry!`
          : `Shop "${data.shop.name}" saved (${data.onChainWarning ?? 'local mode'}).`,
      });
      await loadAll();
      setSelectedShopId(data.shop.id);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create shop' });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleShopPause(shop: Shop) {
    setBusy(`pause-${shop.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/shops/${shop.slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: !shop.paused }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to update shop');
      setNotice({
        type: 'ok',
        text: data.shop.paused ? `Paused "${shop.name}".` : `Resumed "${shop.name}".`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(null);
    }
  }

  async function handleAddSupplier(e: FormEvent) {
    e.preventDefault();
    if (!activeShop) return;
    setBusy('add-supplier');
    setNotice(null);
    try {
      const res = await fetch(`/api/shops/${activeShop.slug}/suppliers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: supName,
          payoutAddress: supWallet,
          maxAutoPayCngn: Number(supMaxCngn),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to register supplier');
      setSupName('');
      setSupWallet('');
      setNotice({
        type: 'ok',
        text: data.supplier.registryTxHash
          ? `Supplier "${data.supplier.name}" locked on-chain in TillFXRegistry!`
          : `Supplier "${data.supplier.name}" verified & private bill link created.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleSupplier(supplier: Supplier) {
    if (!activeShop) return;
    setBusy(`sup-${supplier.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/shops/${activeShop.slug}/suppliers/${supplier.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !supplier.active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to update supplier');
      setNotice({
        type: 'ok',
        text: data.supplier.active
          ? `Re-activated "${supplier.name}".`
          : `Revoked "${supplier.name}" — agent can no longer pay them.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(null);
    }
  }

  async function handleGrantSession(e: FormEvent) {
    e.preventDefault();
    if (!activeShop) return;
    setBusy('grant-session');
    setNotice(null);
    try {
      const res = await fetch('/api/altana/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: activeShop.id,
          weeklyUsdtCap: Number(weeklyUsdtCap),
          weeklyCngnCap: Number(weeklyCngnCap),
          durationDays: Number(durationDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Session grant failed');
      setNotice({
        type: 'ok',
        text: `Granted Altana session key on Celo Mainnet (${data.session.id})!`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Grant failed' });
    } finally {
      setBusy(null);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setBusy(`revoke-${sessionId}`);
    setNotice(null);
    try {
      const res = await fetch('/api/altana/session/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Revoke failed');
      setNotice({
        type: 'ok',
        text: `Session ${sessionId} revoked in 1 transaction on Celo Mainnet.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Revoke failed' });
    } finally {
      setBusy(null);
    }
  }

  function copyBillLink(supplier: Supplier) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/bill/${supplier.billToken}`;
    void navigator.clipboard.writeText(url);
    setCopiedId(supplier.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
      {/* Greeting + Workspace Navigation */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--brand)]">
            Merchant Workspace
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            {merchant.businessName}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted)]">{merchant.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/till"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--forest)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand)]"
          >
            <QrCode className="h-3.5 w-3.5" /> Ring up QR Sale
          </Link>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[var(--brand)] ${loading ? 'animate-spin' : ''}`} />
            Sync Celo
          </button>
        </div>
      </div>

      {/* Horizontal Fintech Workspace Tabs */}
      <div className="mt-6 flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[var(--forest)] text-white'
                  : 'bg-white text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.key === 'shops' && shops.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--panel)] text-[var(--ink)]'
                  }`}
                >
                  {shops.length}
                </span>
              )}
              {t.key === 'guardrails' && liveSessionCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-[var(--mint)] text-[var(--forest)]' : 'bg-[var(--brand-soft)] text-[var(--brand)]'
                  }`}
                >
                  {liveSessionCount} live
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Notice Toast */}
      {notice && (
        <div
          className={`mt-5 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-[#b7e2d1] bg-[var(--brand-soft)] text-[var(--brand-hover)]'
              : 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          {!loading && shops.length === 0 && (
            <div className="rounded-[24px] border border-[#cde6db] bg-[var(--mint-panel)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--brand)]">
                    Welcome inside TillFX
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[var(--ink)]">
                    You&apos;re in — what would you like to do first?
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Set up a business shop whenever you&apos;re ready, or jump straight into QR sales and Naira bank transfers.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('shops')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Name &amp; create my shop
                  </button>
                  <Link
                    href="/till"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] shadow-2xs hover:text-[var(--brand)]"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[var(--brand)]" /> Try QR Till
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTab('cashout')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] shadow-2xs hover:text-[var(--brand)]"
                  >
                    <Building2 className="h-3.5 w-3.5 text-[var(--brand)]" /> Naira Bank Cash-Out
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Hero Deep Forest Treasury Card */}
            <div className="rounded-[28px] bg-[var(--forest)] p-7 text-white lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/70">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Wallet className="h-4 w-4 text-[var(--mint)]" />
                  Altana Smart Agentic Treasury (Celo 42220)
                </span>
                {altana?.explorerUrl && (
                  <a
                    href={altana.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[var(--mint)] hover:underline"
                  >
                    {altana.walletAddress ? shortAddr(altana.walletAddress) : 'Explorer'}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="mt-6 grid gap-6 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-white/60">USD₮ Balance</p>
                  <p className="tnum mt-1 font-display text-3xl font-bold text-white">
                    {altana?.balances?.usdt ?? '—'}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--mint)]">Tether USD</p>
                </div>
                <div>
                  <p className="text-xs text-white/60">cNGN Balance</p>
                  <p className="tnum mt-1 font-display text-3xl font-bold text-white">
                    {altana?.balances?.cngn ?? '—'}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-white/60">Celo Naira</p>
                </div>
                <div>
                  <p className="text-xs text-white/60">CELO Gas</p>
                  <p className="tnum mt-1 font-display text-3xl font-bold text-white">
                    {altana?.balances ? Number(altana.balances.celo).toFixed(3) : '—'}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--gold)]">Mainnet Gas</p>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap gap-2.5 border-t border-white/12 pt-5">
                <Link
                  href="/till"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mint)] px-4 py-2 text-xs font-bold text-[var(--forest)] hover:opacity-90"
                >
                  <QrCode className="h-3.5 w-3.5" /> Collect via QR Till
                </Link>
                <button
                  type="button"
                  onClick={() => setTab('cashout')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" /> Cash out to Naira Bank
                </button>
                <button
                  type="button"
                  onClick={() => setTab('guardrails')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Manage Session Keys
                </button>
              </div>
            </div>

            {/* Right Metrics Stack */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Live Textile FX Rate
                  </p>
                  <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                    Celo Mainnet
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-[var(--muted)]">1 USD₮ → cNGN</span>
                    <span className="tnum font-display text-2xl font-bold text-[var(--brand)]">
                      {fxRate.usdtToCngn ? `₦${fxRate.usdtToCngn.toFixed(2)}` : 'Loading…'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-3">
                    <span className="text-sm text-[var(--muted)]">cNGN → USD₮</span>
                    <span className="tnum font-mono text-base font-semibold text-[var(--ink)]">
                      {fxRate.cngnToUsdt ? `₦${fxRate.cngnToUsdt.toFixed(2)}` : 'Loading…'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--brand)]" /> Active Safety Invariants
                </p>
                <ul className="mt-3 space-y-2 text-xs text-[var(--muted)]">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                    <span>LLM parser has zero money-moving tools</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                    <span>Payees locked on live TillFXRegistry (0x03d4…931e)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                    <span>Raw USD₮.transfer() blocked by Altana EIP-7702</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Setup Checklist / Quick Summary */}
          <div className="grid gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setTab('shops')}
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border)] bg-white p-5 text-left transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">Registered Shops</p>
                <p className="tnum mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                  {shops.length}
                </p>
                <p className="mt-1 text-xs text-[var(--brand)]">
                  {shops.length === 0 ? 'Register your first shop →' : 'Manage shops & payees →'}
                </p>
              </div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--panel)] text-[var(--brand)]">
                <Store className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('shops')}
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border)] bg-white p-5 text-left transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">Verified Suppliers</p>
                <p className="tnum mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                  {suppliers.length}
                </p>
                <p className="mt-1 text-xs text-[var(--brand)]">
                  {suppliers.length === 0 ? 'Lock a supplier wallet →' : 'Open private bill portals →'}
                </p>
              </div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--panel)] text-[var(--brand)]">
                <Users className="h-5 w-5" />
              </span>
            </button>

            <Link
              href="/demo-shop"
              className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-white p-5 transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">2-Line Store Embed</p>
                <p className="mt-1 font-display text-2xl font-bold text-[var(--ink)]">checkout.js</p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--brand)]">
                  Preview live storefront <ArrowUpRight className="h-3.5 w-3.5" />
                </p>
              </div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
                <ArrowUpRight className="h-5 w-5" />
              </span>
            </Link>
          </div>
        </div>
      )}

      {/* TAB 2: SHOPS & VERIFIED SUPPLIERS */}
      {tab === 'shops' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Shops Column */}
          <div className="space-y-5 rounded-[24px] border border-[var(--border)] bg-white p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">Your Shops</h2>
              <span className="font-mono text-xs text-[var(--muted)]">{shops.length} active</span>
            </div>

            {shops.length > 0 && (
              <div className="space-y-2.5">
                {shops.map((shop) => {
                  const selected = shop.id === activeShop?.id;
                  return (
                    <div
                      key={shop.id}
                      onClick={() => setSelectedShopId(shop.id)}
                      className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
                        selected
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)]/60'
                          : 'border-[var(--border)] bg-[var(--panel)]/40 hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[var(--ink)]">{shop.name}</p>
                          <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                            {shortAddr(shop.payoutAddress)} · Settle {shop.settlementCurrency}
                          </p>
                          {shop.registryTxHash && (
                            <a
                              href={`https://celoscan.io/tx/${shop.registryTxHash}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--brand)] hover:underline"
                            >
                              Anchored on Celo <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy === `pause-${shop.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleShopPause(shop);
                          }}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                            shop.paused
                              ? 'border-[var(--brand)] text-[var(--brand)]'
                              : 'border-[var(--border-strong)] bg-white text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {shop.paused ? (
                            <>
                              <PlayCircle className="h-3.5 w-3.5" /> Resume
                            </>
                          ) : (
                            <>
                              <PauseCircle className="h-3.5 w-3.5" /> Pause
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleCreateShop}
              className="space-y-3 border-t border-[var(--border)] pt-5"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Register Shop on TillFXRegistry
              </p>
              <input
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Shop name (e.g. Lagos Craft Roasters)"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              />
              <input
                required
                value={shopPayout}
                onChange={(e) => setShopPayout(e.target.value)}
                placeholder="Verified payout Celo wallet (0x...)"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              />
              <select
                value={settlementCurrency}
                onChange={(e) => setSettlementCurrency(e.target.value as 'USDT' | 'CNGN')}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-xs font-medium text-[var(--ink)] outline-none"
              >
                <option value="USDT">Hold Treasury in USD₮ (Hedge Naira)</option>
                <option value="CNGN">Hold Treasury in cNGN (Celo Naira)</option>
              </select>
              <button
                type="submit"
                disabled={busy === 'create-shop'}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand)] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {busy === 'create-shop' ? 'Anchoring on Celo Mainnet…' : 'Register Shop On-Chain'}
              </button>
            </form>
          </div>

          {/* Verified Suppliers Column */}
          <div className="space-y-5 rounded-[24px] border border-[var(--border)] bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Verified Local Suppliers
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Lock independent supplier wallets on-chain. Bills submitted via private links can
                  only ever settle to these addresses.
                </p>
              </div>
              {activeShop && (
                <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--brand)]">
                  {activeShop.name}
                </span>
              )}
            </div>

            {activeShop ? (
              <>
                <form
                  onSubmit={handleAddSupplier}
                  className="grid gap-3 rounded-2xl bg-[var(--panel)] p-4 sm:grid-cols-2"
                >
                  <input
                    required
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Supplier name (e.g. Kano Beans Ltd)"
                    className="rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                  />
                  <input
                    required
                    type="number"
                    min="0"
                    step="500"
                    value={supMaxCngn}
                    onChange={(e) => setSupMaxCngn(e.target.value)}
                    placeholder="Auto-pay cap (cNGN)"
                    className="tnum rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 font-mono text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                  />
                  <input
                    required
                    value={supWallet}
                    onChange={(e) => setSupWallet(e.target.value)}
                    placeholder="Independent supplier Celo wallet (0x...)"
                    className="rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)] sm:col-span-2"
                  />
                  <button
                    type="submit"
                    disabled={busy === 'add-supplier'}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand)] disabled:opacity-50 sm:col-span-2"
                  >
                    <Lock className="h-4 w-4" />
                    {busy === 'add-supplier'
                      ? 'Locking Supplier on TillFXRegistry…'
                      : 'Lock Verified Supplier & Generate Bill Link'}
                  </button>
                </form>

                <div className="space-y-3">
                  {activeSuppliers.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[var(--border-strong)] p-6 text-center text-sm text-[var(--muted)]">
                      No verified suppliers yet. Lock your first independent supplier wallet above
                      to open their 5-layer Bill Portal.
                    </p>
                  ) : (
                    activeSuppliers.map((sup) => (
                      <div
                        key={sup.id}
                        className="rounded-2xl border border-[var(--border)] bg-[var(--panel)]/40 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[var(--ink)]">{sup.name}</p>
                            <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                              Locked cNGN wallet: {shortAddr(sup.payoutAddress)}
                            </p>
                            <p className="tnum mt-0.5 text-xs text-[var(--muted)]">
                              Auto-pay ceiling:{' '}
                              <strong className="font-mono text-[var(--ink)]">
                                {fmtMinor(sup.maxAutoPayCngnMinor, 'cNGN')}
                              </strong>{' '}
                              (above asks owner)
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                              sup.active
                                ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                                : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                            }`}
                          >
                            {sup.active ? 'Verified' : 'Revoked'}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3 text-xs">
                          <Link
                            href={`/bill/${sup.billToken}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--forest)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--brand)]"
                          >
                            Open Bill Portal <ExternalLink className="h-3 w-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => copyBillLink(sup)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1.5 font-medium text-[var(--ink)] hover:border-[var(--brand)]"
                          >
                            <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
                            {copiedId === sup.id ? 'Copied!' : 'Copy Bill Link'}
                          </button>
                          <button
                            type="button"
                            disabled={busy === `sup-${sup.id}`}
                            onClick={() => void handleToggleSupplier(sup)}
                            className={`ml-auto cursor-pointer rounded-full border px-3 py-1.5 font-semibold ${
                              sup.active
                                ? 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'border-[#b7e2d1] bg-[var(--brand-soft)] text-[var(--brand)]'
                            }`}
                          >
                            {sup.active ? 'Revoke' : 'Re-activate'}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="rounded-2xl bg-[var(--panel)] p-6 text-sm text-[var(--muted)]">
                Register your shop on the left first to lock verified suppliers.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ALTANA GUARDRAILS */}
      {tab === 'guardrails' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-[24px] border border-[var(--border)] bg-white p-6 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Grant Scoped Altana Session Key
              </h2>
              <span className="rounded-full bg-[var(--panel)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--muted)]">
                EIP-7702 · On-Chain
              </span>
            </div>

            <div className="rounded-2xl bg-[var(--panel)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Strict On-Chain Contract Allowlist
              </p>
              <ul className="mt-2.5 space-y-1.5 font-mono text-[11px] text-[var(--ink)]">
                {(altana?.allowlist ?? []).map((item) => (
                  <li key={item} className="truncate">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            {activeShop ? (
              <form onSubmit={handleGrantSession} className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-[var(--ink)]">
                  Weekly USD₮ Cap
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={weeklyUsdtCap}
                    onChange={(e) => setWeeklyUsdtCap(e.target.value)}
                    className="tnum mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3 py-2.5 font-mono text-sm text-[var(--ink)]"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--ink)]">
                  Weekly cNGN Cap
                  <input
                    type="number"
                    step="500"
                    min="500"
                    value={weeklyCngnCap}
                    onChange={(e) => setWeeklyCngnCap(e.target.value)}
                    className="tnum mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3 py-2.5 font-mono text-sm text-[var(--ink)]"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--ink)]">
                  Expiry (Days)
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="tnum mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3 py-2.5 font-mono text-sm text-[var(--ink)]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy === 'grant-session'}
                  className="mt-1 cursor-pointer rounded-full bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand)] disabled:opacity-50 sm:col-span-3"
                >
                  {busy === 'grant-session'
                    ? 'Granting Altana Session on Celo Mainnet…'
                    : 'Grant Scoped Altana Session Key'}
                </button>
              </form>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Register a shop in the <strong>Shops &amp; Suppliers</strong> tab first.
              </p>
            )}
          </div>

          <div className="space-y-4 rounded-[24px] border border-[var(--border)] bg-white p-6 lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Active &amp; Historical Session Keys ({activeSessions.length})
            </h2>
            {activeSessions.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[var(--border-strong)] p-6 text-center text-sm text-[var(--muted)]">
                No Altana session keys granted yet. Grant one on the left to authorize bounded
                autonomous supplier payouts on Celo Mainnet.
              </p>
            ) : (
              <div className="space-y-3">
                {activeSessions.map((ses) => (
                  <div
                    key={ses.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)]/45 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[var(--ink)]">{ses.id}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                            ses.status === 'active'
                              ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                              : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          }`}
                        >
                          {ses.status}
                        </span>
                      </div>
                      <p className="tnum mt-1 font-mono text-[var(--muted)]">
                        Cap: {fmtMinor(ses.weeklyUsdtCapMinor, 'USD₮')}/wk ·{' '}
                        {fmtMinor(ses.weeklyCngnCapMinor, 'cNGN')}/wk · Exp{' '}
                        {new Date(ses.expiry * 1000).toLocaleDateString()}
                      </p>
                      {ses.grantTxHash && (
                        <a
                          href={`https://celoscan.io/tx/${ses.grantTxHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-mono text-[var(--brand)] hover:underline"
                        >
                          Grant tx: {shortAddr(ses.grantTxHash)} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {ses.status === 'active' && (
                      <button
                        type="button"
                        disabled={busy === `revoke-${ses.id}`}
                        onClick={() => void handleRevokeSession(ses.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-1.5 font-semibold text-[var(--danger)] hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {busy === `revoke-${ses.id}` ? 'Revoking…' : '1-Tx Revoke'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DIRECT NIGERIAN BANK CASH-OUT */}
      {tab === 'cashout' && (
        <div className="mt-6">
          <SwitchCashoutPanel />
        </div>
      )}
    </div>
  );
}
