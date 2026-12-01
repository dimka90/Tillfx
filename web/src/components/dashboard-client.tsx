'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  KeyRound,
  Landmark,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';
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

interface ProofItem {
  id: string;
  kind: string;
  label: string;
  txHash: string;
  attributionTag: string;
  amountLabel?: string | null;
  createdAt: string;
}

type TabKey = 'dashboard' | 'cashout' | 'agent' | 'shop';

const GUARDRAIL_RULES = [
  {
    allowed: true,
    title: 'Textile FX swaps (USDT ↔ cNGN)',
    detail: 'LimitOrderReactor · 0xa9AA…5b3',
  },
  {
    allowed: true,
    title: 'Verified supplier settlements',
    detail: 'Only wallets locked on TillFXRegistry',
  },
  {
    allowed: true,
    title: 'On-chain settlement receipts',
    detail: 'TillFXRegistry · 0x03d4…931e',
  },
  {
    allowed: false,
    title: 'Direct USDT.transfer() calls',
    detail: 'Hard-blocked on-chain by Altana EIP-7702',
  },
];

function fmtMinor(minor: string, suffix: string) {
  const num = Number(BigInt(minor)) / 1e6;
  return `${num.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${suffix}`;
}

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function formatUsd(raw: string | undefined): string {
  if (raw === undefined) return '$0.00';
  const n = Number(raw);
  if (!Number.isFinite(n)) return '$0.00';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatNgn(raw: string | number | undefined): string {
  if (raw === undefined) return '₦0.00';
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return '₦0.00';
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatActivityTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function DashboardClient({ merchant }: { merchant: MerchantProfile }) {
  const { logout } = useTillFXAuth();
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [shops, setShops] = useState<Shop[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [altana, setAltana] = useState<AltanaState | null>(null);
  const [proofs, setProofs] = useState<ProofItem[]>([]);
  const [fxRate, setFxRate] = useState<{ usdtToCngn: number | null; cngnToUsdt: number | null }>({
    usdtToCngn: null,
    cngnToUsdt: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Forms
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
      const [shopsRes, altanaRes, proofsRes, fx1Res, fx2Res] = await Promise.all([
        fetch('/api/shops').then((r) => r.json()),
        fetch('/api/altana/session').then((r) => r.json()),
        fetch('/api/proofs').then((r) => r.json()).catch(() => ({ proofs: [] })),
        fetch('/api/fx/preview?direction=usdt_to_cngn&amount=1').then((r) => r.json()).catch(() => null),
        fetch('/api/fx/preview?direction=cngn_to_usdt&amount=1500').then((r) => r.json()).catch(() => null),
      ]);

      const nextShops: Shop[] = shopsRes.shops ?? [];
      setShops(nextShops);
      setSuppliers(shopsRes.suppliers ?? []);
      setAltana(altanaRes);
      setProofs(Array.isArray(proofsRes?.proofs) ? proofsRes.proofs : []);

      if (shopsRes.defaultAgentWallet) {
        setShopPayout((prev) => prev || shopsRes.defaultAgentWallet);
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
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeShop = shops.find((s) => s.id === selectedShopId) ?? null;
  const activeSuppliers = suppliers.filter((s) => s.shopId === activeShop?.id);
  const activeSessions = (altana?.sessions ?? []).filter(
    (s) => !activeShop || s.shopId === activeShop.id,
  );
  const liveSessionCount = activeSessions.filter((s) => s.status === 'active').length;
  const displayWallet = merchant.walletAddress ?? altana?.walletAddress ?? null;

  const usdtBalanceNum = Number(altana?.balances?.usdt ?? 0);
  const cngnBalanceNum = Number(altana?.balances?.cngn ?? 0);
  const ngnEquivalent =
    altana?.balances && fxRate.usdtToCngn
      ? usdtBalanceNum * fxRate.usdtToCngn + cngnBalanceNum
      : null;

  function copyValue(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  }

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
      if (!res.ok) throw new Error(data.error ?? 'Failed to register shop');
      setShopName('');
      setNotice({
        type: 'ok',
        text: `Registered "${data.shop.name}" on Celo Mainnet.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Shop registration failed' });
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
      if (!res.ok) throw new Error(data.error ?? 'Update failed');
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
      if (!res.ok) throw new Error(data.error ?? 'Could not add supplier');
      setSupName('');
      setSupWallet('');
      setNotice({
        type: 'ok',
        text: `Locked "${data.supplier.name}" on TillFXRegistry. Private bill link ready.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Supplier add failed' });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleSupplier(sup: Supplier) {
    if (!activeShop) return;
    setBusy(`sup-${sup.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/shops/${activeShop.slug}/suppliers/${sup.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !sup.active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Supplier update failed');
      setNotice({
        type: 'ok',
        text: data.supplier.active ? `Re-activated "${sup.name}".` : `Revoked "${sup.name}".`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Supplier update failed' });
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
        text: `Granted Altana session key (${data.session.id}).`,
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
        text: `Revoked session ${sessionId} on Celo Mainnet.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Revoke failed' });
    } finally {
      setBusy(null);
    }
  }

  function renderSidebar(closeDrawer?: () => void) {
    const navBtn = (active: boolean) =>
      `flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors ${
        active
          ? 'bg-[#f1f3f2] font-semibold text-[var(--ink)]'
          : 'font-medium text-[#525c59] hover:bg-[#f6f7f6] hover:text-[var(--ink)]'
      }`;

    return (
      <div className="flex h-full flex-col justify-between bg-white px-3.5 py-5">
        <div>
          {/* Clean Brand Mark */}
          <div className="px-2 pb-6">
            <BrandLogo href="/" />
          </div>

          {/* 5 Calm Human Navigation Items */}
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setTab('dashboard');
                closeDrawer?.();
              }}
              className={navBtn(tab === 'dashboard')}
            >
              <LayoutGrid className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>Dashboard</span>
            </button>

            <Link
              href="/till"
              onClick={closeDrawer}
              className={navBtn(false)}
            >
              <ScanLine className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>Checkout</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setTab('cashout');
                closeDrawer?.();
              }}
              className={navBtn(tab === 'cashout')}
            >
              <Landmark className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>Cash out</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('agent');
                closeDrawer?.();
              }}
              className={navBtn(tab === 'agent')}
            >
              <Sparkles className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>AI agent</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('shop');
                closeDrawer?.();
              }}
              className={navBtn(tab === 'shop')}
            >
              <Store className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>My shop</span>
            </button>
          </nav>

          {/* Subtle Secondary Links */}
          <div className="mt-6 border-t border-[#eff2f0] pt-4 space-y-1">
            <Link
              href="/demo-shop"
              onClick={closeDrawer}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium text-[#737e7a] transition-colors hover:bg-[#f6f7f6] hover:text-[var(--ink)]"
            >
              <span>Demo storefront</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </Link>
            <Link
              href="/proof"
              onClick={closeDrawer}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium text-[#737e7a] transition-colors hover:bg-[#f6f7f6] hover:text-[var(--ink)]"
            >
              <span>On-chain proofs</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </Link>
          </div>
        </div>

        {/* Ultra-Clean Minimal Wallet & User Footer */}
        <div className="space-y-3 border-t border-[#eff2f0] px-1 pt-4">
          {displayWallet && (
            <button
              type="button"
              onClick={() => copyValue('sidebar-wallet', displayWallet)}
              className="flex w-full cursor-pointer items-center justify-between text-xs text-[#697370] transition-colors hover:text-[var(--ink)]"
            >
              <span>Wallet</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-[var(--ink)]">
                {shortAddr(displayWallet)}
                {copiedKey === 'sidebar-wallet' ? (
                  <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#8a9490]" />
                )}
              </span>
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#eff2f0] font-display text-xs font-bold text-[var(--ink)]">
                {merchant.businessName.slice(0, 1).toUpperCase()}
              </span>
              <span className="truncate text-[12.5px] font-medium text-[var(--ink)]">
                {merchant.email}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Sign out"
              aria-label="Sign out"
              className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-[#737e7a] transition-colors hover:bg-[#f6f7f6] hover:text-[var(--danger)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f6f7f6] text-[var(--ink)]">
      {/* SLIM FIXED WHITE SIDEBAR */}
      <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 border-r border-[#eaeceb] bg-white lg:block">
        {renderSidebar()}
      </aside>

      {/* MOBILE TOP BAR + SLIDE DRAWER */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#eaeceb] bg-white/95 px-4 backdrop-blur-xs lg:hidden">
          <BrandLogo href="/" />
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open menu"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-[#eaeceb] text-[var(--ink)]"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-black/35 backdrop-blur-xs lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <div className="relative h-full w-[256px] bg-white shadow-2xl">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 z-10 grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#697370] hover:bg-[#f3f5f4]"
              >
                <X className="h-4 w-4" />
              </button>
              {renderSidebar(() => setMobileNavOpen(false))}
            </div>
          </div>
        )}

        {/* SERENE CENTERED MAIN CANVAS */}
        <main className="mx-auto w-full max-w-[780px] flex-1 px-4 py-8 sm:px-6 sm:py-12">
          {/* Clean Dismissible Toast Notice */}
          {notice && (
            <div
              className={`mb-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-[#cde6db] bg-[#eef8f3] text-[var(--brand-hover)]'
                  : 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {notice.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                {notice.text}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* ==================== VIEW 1: DASHBOARD (ULTRA-CLEAN 3-BLOCK STACK) ==================== */}
          {tab === 'dashboard' && (
            <div className="space-y-5">
              {/* BLOCK 1: HERO WHITE BALANCE SUMMARY CARD */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="p-6 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13px] text-[#6d7774]">
                      Treasury · {activeShop ? activeShop.name : merchant.businessName}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadAll()}
                      title="Refresh Celo balances"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[#6d7774] transition-colors hover:bg-[#f4f6f5] hover:text-[var(--ink)]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[var(--brand)]' : ''}`} />
                      {fxRate.usdtToCngn ? (
                        <span className="tnum font-mono text-[11.5px]">
                          $1 = ₦{fxRate.usdtToCngn.toFixed(0)}
                        </span>
                      ) : (
                        <span>Sync</span>
                      )}
                    </button>
                  </div>

                  <p className="tnum mt-2 font-display text-[42px] font-bold leading-none tracking-[-0.035em] text-[var(--ink)] sm:text-[46px]">
                    {formatUsd(altana?.balances?.usdt)}
                  </p>
                  <p className="tnum mt-2 text-[13px] text-[#6d7774]">
                    {ngnEquivalent !== null ? `${formatNgn(ngnEquivalent)} est.` : 'Celo Mainnet'} ·{' '}
                    {formatNgn(altana?.balances?.cngn)} cNGN ·{' '}
                    {altana?.balances ? `${Number(altana.balances.celo).toFixed(2)} CELO` : '—'}
                  </p>
                </div>

                {/* Clean Row 1: Altana Smart Treasury */}
                <div className="flex items-center justify-between border-t border-[#f0f2f1] px-6 py-4 text-[13.5px] sm:px-7">
                  <span className="text-[#525c59]">Altana treasury</span>
                  {altana?.walletAddress ? (
                    <a
                      href={altana.explorerUrl ?? `https://celoscan.io/address/${altana.walletAddress}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
                    >
                      {shortAddr(altana.walletAddress)}
                      <ExternalLink className="h-3.5 w-3.5 text-[#8a9490]" />
                    </a>
                  ) : (
                    <span className="font-semibold text-[var(--ink)]">Celo 42220</span>
                  )}
                </div>

                {/* Clean Row 2: AI Agent Guardrails */}
                <button
                  type="button"
                  onClick={() => setTab('agent')}
                  className="flex w-full cursor-pointer items-center justify-between border-t border-[#f0f2f1] px-6 py-4 text-left text-[13.5px] transition-colors hover:bg-[#fafbfa] sm:px-7"
                >
                  <span className="text-[#525c59]">AI agent spend guard</span>
                  <span className="inline-flex items-center gap-2 font-semibold text-[var(--ink)]">
                    <span className="tnum">
                      {liveSessionCount > 0 ? `${liveSessionCount} active key` : '5-layer active'}
                    </span>
                    <span className="inline-flex items-center text-[13px] font-semibold text-[var(--ink)]">
                      Manage <ChevronRight className="ml-0.5 h-3.5 w-3.5 text-[#737e7a]" />
                    </span>
                  </span>
                </button>
              </section>

              {/* BLOCK 2: 4 MINIMAL ACTION CARDS */}
              <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <Link
                  href="/till"
                  className="group rounded-[18px] border border-[#ebebea] bg-white p-5 shadow-[0_2px_10px_rgba(17,21,20,0.025)] transition-all hover:border-[#d5dcd8] hover:shadow-[0_6px_20px_rgba(17,21,20,0.05)]"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--brand-soft)] group-hover:text-[var(--brand)]">
                    <QrCode className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  </span>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">Checkout</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Ring up a sale</p>
                </Link>

                <button
                  type="button"
                  onClick={() => setTab('cashout')}
                  className="group cursor-pointer rounded-[18px] border border-[#ebebea] bg-white p-5 text-left shadow-[0_2px_10px_rgba(17,21,20,0.025)] transition-all hover:border-[#d5dcd8] hover:shadow-[0_6px_20px_rgba(17,21,20,0.05)]"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--brand-soft)] group-hover:text-[var(--brand)]">
                    <Landmark className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  </span>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">Cash out</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Withdraw to bank</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('agent')}
                  className="group cursor-pointer rounded-[18px] border border-[#ebebea] bg-white p-5 text-left shadow-[0_2px_10px_rgba(17,21,20,0.025)] transition-all hover:border-[#d5dcd8] hover:shadow-[0_6px_20px_rgba(17,21,20,0.05)]"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--brand-soft)] group-hover:text-[var(--brand)]">
                    <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  </span>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">AI agent</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Spend cap &amp; bills</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('shop')}
                  className="group cursor-pointer rounded-[18px] border border-[#ebebea] bg-white p-5 text-left shadow-[0_2px_10px_rgba(17,21,20,0.025)] transition-all hover:border-[#d5dcd8] hover:shadow-[0_6px_20px_rgba(17,21,20,0.05)]"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--brand-soft)] group-hover:text-[var(--brand)]">
                    <Store className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  </span>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">My shop</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">
                    {shops.length === 0 ? 'Set up your shop' : `${shops.length} shop · ${suppliers.length} suppliers`}
                  </p>
                </button>
              </section>

              {/* BLOCK 3: CLEAN RECENT ACTIVITY LIST */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Recent activity</h2>
                  <Link
                    href="/proof"
                    className="inline-flex items-center text-[13px] font-medium text-[#525c59] hover:text-[var(--ink)]"
                  >
                    See all <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                  </Link>
                </div>

                {proofs.length === 0 ? (
                  <div className="mt-5 rounded-2xl bg-[#f8f9f8] px-5 py-8 text-center">
                    <p className="text-[13.5px] font-medium text-[var(--ink)]">No activity yet</p>
                    <p className="mt-1 text-xs text-[#737e7a]">
                      Ring up a sale in Checkout or register your shop to see live Celo receipts here.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-1">
                    {proofs.slice(0, 5).map((item) => (
                      <a
                        key={item.id}
                        href={`https://celoscan.io/tx/${item.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-[#f6f7f6]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e7f5ee] text-[var(--brand)]">
                            <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                              {item.label}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[#737e7a]">
                              {formatActivityTime(item.createdAt) || shortAddr(item.txHash)}
                            </p>
                          </div>
                        </div>
                        <span className="tnum shrink-0 font-mono text-[13.5px] font-semibold text-[var(--brand)]">
                          {item.amountLabel ?? 'Verified ✓'}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== VIEW 2: CASH OUT (NIGERIAN BANK) ==================== */}
          {tab === 'cashout' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                  Cash out
                </h1>
                <p className="mt-1 text-[13.5px] text-[#6d7774]">
                  Convert Celo USDT straight into any Nigerian bank account via Switch.
                </p>
              </div>
              <SwitchCashoutPanel />
            </div>
          )}

          {/* ==================== VIEW 3: AI AGENT (ALTANA GUARDRAILS) ==================== */}
          {tab === 'agent' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                  AI agent
                </h1>
                <p className="mt-1 text-[13.5px] text-[#6d7774]">
                  Spending limits and on-chain guardrails enforced by Altana EIP-7702.
                </p>
              </div>

              {/* Card 1: Spending Card & Permissions */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">Spending permissions</h2>
                  <span className="rounded-full bg-[#eef8f3] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--brand)]">
                    Altana EIP-7702
                  </span>
                </div>

                <div className="mt-4 divide-y divide-[#f0f2f1]">
                  {GUARDRAIL_RULES.map((rule) => (
                    <div key={rule.title} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                            rule.allowed
                              ? 'bg-[#e7f5ee] text-[var(--brand)]'
                              : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          }`}
                        >
                          {rule.allowed ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                          ) : (
                            <Ban className="h-3.5 w-3.5" strokeWidth={2.2} />
                          )}
                        </span>
                        <div>
                          <p className="text-[13.5px] font-medium text-[var(--ink)]">{rule.title}</p>
                          <p className="font-mono text-[11px] text-[#737e7a]">{rule.detail}</p>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10.5px] font-semibold ${
                          rule.allowed ? 'text-[var(--brand)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {rule.allowed ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                  ))}
                </div>

                {activeShop ? (
                  <form
                    onSubmit={handleGrantSession}
                    className="mt-5 space-y-4 border-t border-[#f0f2f1] pt-5"
                  >
                    <div className="grid gap-3.5 sm:grid-cols-3">
                      <div>
                        <label htmlFor="cap-usdt" className="block text-xs font-medium text-[#525c59]">
                          Weekly USDT cap
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 focus-within:border-[var(--brand)]">
                          <span className="font-mono text-sm text-[#737e7a]">$</span>
                          <input
                            id="cap-usdt"
                            type="number"
                            step="0.5"
                            min="1"
                            value={weeklyUsdtCap}
                            onChange={(e) => setWeeklyUsdtCap(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 pl-1.5 font-mono text-sm text-[var(--ink)] outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="cap-cngn" className="block text-xs font-medium text-[#525c59]">
                          Weekly cNGN cap
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 focus-within:border-[var(--brand)]">
                          <span className="font-mono text-sm text-[#737e7a]">₦</span>
                          <input
                            id="cap-cngn"
                            type="number"
                            step="500"
                            min="500"
                            value={weeklyCngnCap}
                            onChange={(e) => setWeeklyCngnCap(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 pl-1.5 font-mono text-sm text-[var(--ink)] outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="cap-days" className="block text-xs font-medium text-[#525c59]">
                          Expires in
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 focus-within:border-[var(--brand)]">
                          <input
                            id="cap-days"
                            type="number"
                            min="1"
                            max="30"
                            value={durationDays}
                            onChange={(e) => setDurationDays(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 font-mono text-sm text-[var(--ink)] outline-none"
                          />
                          <span className="text-xs text-[#737e7a]">days</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy === 'grant-session'}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
                    >
                      <KeyRound className="h-4 w-4" />
                      {busy === 'grant-session' ? 'Granting session key…' : 'Grant spending session key'}
                    </button>
                  </form>
                ) : (
                  <div className="mt-5 border-t border-[#f0f2f1] pt-5">
                    <button
                      type="button"
                      onClick={() => setTab('shop')}
                      className="cursor-pointer text-xs font-semibold text-[var(--brand)] hover:underline"
                    >
                      Create your shop in My shop first →
                    </button>
                  </div>
                )}
              </section>

              {/* Card 2: Active Session Keys */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                    Session keys ({activeSessions.length})
                  </h2>
                  <span className="text-xs text-[#737e7a]">1-tx instant revoke</span>
                </div>

                {activeSessions.length === 0 ? (
                  <div className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-7 text-center">
                    <p className="text-[13.5px] font-medium text-[var(--ink)]">No active session keys</p>
                    <p className="mt-1 text-xs text-[#737e7a]">
                      Grant a scoped key above to let your AI agent pay verified supplier bills within weekly caps.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {activeSessions.map((ses) => (
                      <div
                        key={ses.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eff2f0] bg-[#fafbfa] p-4 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[var(--ink)]">{ses.id}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                ses.status === 'active'
                                  ? 'bg-[#e7f5ee] text-[var(--brand)]'
                                  : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              }`}
                            >
                              {ses.status}
                            </span>
                          </div>
                          <p className="tnum mt-1 font-mono text-[#6d7774]">
                            {fmtMinor(ses.weeklyUsdtCapMinor, 'USDT')}/wk ·{' '}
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
                              {shortAddr(ses.grantTxHash)} <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        {ses.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy === `revoke-${ses.id}`}
                            onClick={() => void handleRevokeSession(ses.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3 py-1.5 font-semibold text-[var(--danger)] hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {busy === `revoke-${ses.id}` ? 'Revoking…' : 'Revoke'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== VIEW 4: MY SHOP (SHOPS + VERIFIED SUPPLIERS) ==================== */}
          {tab === 'shop' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                  My shop
                </h1>
                <p className="mt-1 text-[13.5px] text-[#6d7774]">
                  Manage registered shops and verified supplier bill portals on Celo Mainnet.
                </p>
              </div>

              {/* Card 1: Shops */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">Shops</h2>
                  <span className="text-xs text-[#737e7a]">{shops.length} active</span>
                </div>

                {shops.length > 0 && (
                  <div className="mt-4 space-y-2.5">
                    {shops.map((shop) => {
                      const selected = shop.id === activeShop?.id;
                      return (
                        <div
                          key={shop.id}
                          onClick={() => setSelectedShopId(shop.id)}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                            selected
                              ? 'border-[var(--brand)] bg-[#eef8f3]/60'
                              : 'border-[#eff2f0] bg-[#fafbfa] hover:border-[#d5dcd8]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                              {shop.name}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-[#6d7774]">
                              {shortAddr(shop.payoutAddress)} · Settle {shop.settlementCurrency}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy === `pause-${shop.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleShopPause(shop);
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[#e0e4e2] bg-white px-3 py-1.5 text-xs font-medium text-[#525c59] hover:text-[var(--ink)]"
                          >
                            {shop.paused ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5 text-[var(--brand)]" /> Resume
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" /> Pause
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={handleCreateShop}
                  className="mt-5 space-y-4 border-t border-[#f0f2f1] pt-5"
                >
                  <p className="text-[13.5px] font-semibold text-[var(--ink)]">Register a new shop</p>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="shop-name" className="block text-xs font-medium text-[#525c59]">
                        Business name
                      </label>
                      <input
                        id="shop-name"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="e.g. Lagos Craft Roasters"
                        className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="shop-payout" className="block text-xs font-medium text-[#525c59]">
                        Payout Celo wallet
                      </label>
                      <input
                        id="shop-payout"
                        required
                        value={shopPayout}
                        onChange={(e) => setShopPayout(e.target.value)}
                        placeholder="0x..."
                        className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#525c59]">
                      Treasury currency
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSettlementCurrency('USDT')}
                        className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                          settlementCurrency === 'USDT'
                            ? 'border-[var(--brand)] bg-[#eef8f3] font-semibold text-[var(--ink)]'
                            : 'border-[#e0e4e2] bg-white text-[#6d7774]'
                        }`}
                      >
                        Hold USDT (Dollar hedge)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettlementCurrency('CNGN')}
                        className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                          settlementCurrency === 'CNGN'
                            ? 'border-[var(--brand)] bg-[#eef8f3] font-semibold text-[var(--ink)]'
                            : 'border-[#e0e4e2] bg-white text-[#6d7774]'
                        }`}
                      >
                        Hold cNGN (Celo Naira)
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy === 'create-shop'}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {busy === 'create-shop' ? 'Registering on Celo…' : 'Register shop on-chain'}
                  </button>
                </form>
              </section>

              {/* Card 2: Verified Suppliers */}
              <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                      Verified suppliers
                    </h2>
                    <p className="mt-0.5 text-xs text-[#737e7a]">
                      Locked on-chain so bills can never be rerouted by prompt injection.
                    </p>
                  </div>
                  {activeShop && (
                    <span className="rounded-full bg-[#eef8f3] px-2.5 py-1 text-xs font-medium text-[var(--brand)]">
                      {activeShop.name}
                    </span>
                  )}
                </div>

                {activeShop ? (
                  <>
                    <form
                      onSubmit={handleAddSupplier}
                      className="mt-5 space-y-3.5 rounded-2xl bg-[#f8f9f8] p-4 sm:p-5"
                    >
                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <div>
                          <label htmlFor="sup-name" className="block text-xs font-medium text-[#525c59]">
                            Supplier name
                          </label>
                          <input
                            id="sup-name"
                            required
                            value={supName}
                            onChange={(e) => setSupName(e.target.value)}
                            placeholder="e.g. Kano Beans Ltd"
                            className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                          />
                        </div>

                        <div>
                          <label htmlFor="sup-cap" className="block text-xs font-medium text-[#525c59]">
                            Auto-pay limit (cNGN)
                          </label>
                          <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3.5 focus-within:border-[var(--brand)]">
                            <span className="font-mono text-sm text-[#737e7a]">₦</span>
                            <input
                              id="sup-cap"
                              required
                              type="number"
                              min="0"
                              step="500"
                              value={supMaxCngn}
                              onChange={(e) => setSupMaxCngn(e.target.value)}
                              className="tnum w-full bg-transparent py-2.5 pl-2 font-mono text-sm text-[var(--ink)] outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="sup-wallet" className="block text-xs font-medium text-[#525c59]">
                          Supplier Celo wallet address
                        </label>
                        <input
                          id="sup-wallet"
                          required
                          value={supWallet}
                          onChange={(e) => setSupWallet(e.target.value)}
                          placeholder="0x..."
                          className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy === 'add-supplier'}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50"
                      >
                        <Lock className="h-4 w-4" />
                        {busy === 'add-supplier'
                          ? 'Locking supplier on-chain…'
                          : 'Lock supplier & generate bill link'}
                      </button>
                    </form>

                    {activeSuppliers.length === 0 ? (
                      <p className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-6 text-center text-xs text-[#737e7a]">
                        No verified suppliers yet. Lock one above to open their private Bill Portal.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-2.5">
                        {activeSuppliers.map((sup) => (
                          <div
                            key={sup.id}
                            className="rounded-2xl border border-[#eff2f0] bg-[#fafbfa] p-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[14px] font-semibold text-[var(--ink)]">{sup.name}</p>
                                <p className="mt-0.5 font-mono text-xs text-[#6d7774]">
                                  {shortAddr(sup.payoutAddress)} · Auto-pay up to{' '}
                                  {fmtMinor(sup.maxAutoPayCngnMinor, 'cNGN')}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  sup.active
                                    ? 'bg-[#e7f5ee] text-[var(--brand)]'
                                    : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                }`}
                              >
                                {sup.active ? 'Verified' : 'Revoked'}
                              </span>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#eff2f0] pt-3 text-xs">
                              <Link
                                href={`/bill/${sup.billToken}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--ink)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--brand)]"
                              >
                                Open Bill Portal <ExternalLink className="h-3 w-3" />
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(
                                    sup.id,
                                    `${typeof window !== 'undefined' ? window.location.origin : ''}/bill/${sup.billToken}`,
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e0e4e2] bg-white px-3 py-1.5 font-medium text-[var(--ink)]"
                              >
                                <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
                                {copiedKey === sup.id ? 'Copied' : 'Copy link'}
                              </button>
                              <button
                                type="button"
                                disabled={busy === `sup-${sup.id}`}
                                onClick={() => void handleToggleSupplier(sup)}
                                className="ml-auto cursor-pointer font-semibold text-[var(--danger)] hover:underline"
                              >
                                {sup.active ? 'Revoke' : 'Re-activate'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-6 text-center text-xs text-[#737e7a]">
                    Register your shop above first to lock verified local suppliers.
                  </p>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
