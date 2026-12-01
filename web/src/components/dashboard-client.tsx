'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Users,
  Wallet,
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

type TabKey = 'overview' | 'shops' | 'guardrails' | 'cashout';

const WORKSPACE_NAV: {
  key: TabKey;
  label: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    key: 'overview',
    label: 'Overview',
    subtitle: 'Treasury balances, live Textile FX, and recent on-chain activity.',
    icon: LayoutDashboard,
  },
  {
    key: 'shops',
    label: 'Shops & Suppliers',
    subtitle: 'Register merchant payees and lock verified supplier wallets on Celo.',
    icon: Store,
  },
  {
    key: 'guardrails',
    label: 'Altana Guardrails',
    subtitle: 'Configure weekly spend limits, contract allowlists, and instant revoke.',
    icon: ShieldCheck,
  },
  {
    key: 'cashout',
    label: 'Bank Cash-Out',
    subtitle: 'Withdraw Celo USDT directly into any of 367 Nigerian banks via Switch.',
    icon: Landmark,
  },
];

const GUARDRAIL_PERMISSIONS = [
  {
    allowed: true,
    title: 'Textile FX Market Swaps',
    detail: 'LimitOrderReactor · 0xa9AA…5b3 (USDT ↔ cNGN)',
  },
  {
    allowed: true,
    title: 'Verified Supplier Payouts (cNGN)',
    detail: 'Permit2 + cNGN settled only to TillFXRegistry payees',
  },
  {
    allowed: true,
    title: 'On-Chain Receipt Logging',
    detail: 'TillFXRegistry.recordSettlement · 0x03d4…931e',
  },
  {
    allowed: false,
    title: 'Direct USDT.transfer() Calls',
    detail: 'Hard-blocked on-chain — prevents wallet drains',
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
  if (raw === undefined) return '—';
  const n = Number(raw);
  if (!Number.isFinite(n)) return '—';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatNgn(raw: string | number | undefined): string {
  if (raw === undefined) return '—';
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return '—';
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function kindBadgeLabel(kind: string): string {
  const map: Record<string, string> = {
    registry_deploy: 'Registry',
    erc8004_register: 'ERC-8004',
    shop_register: 'Shop Lock',
    supplier_register: 'Supplier Lock',
    altana_grant: 'Session Grant',
    altana_revoke: 'Session Revoke',
    textile_swap: 'Textile FX',
    cngn_payout: 'Supplier Paid',
    x402_checkout: 'x402 Agent',
    switch_ramp: 'Switch Bank',
  };
  return map[kind] ?? kind;
}

export function DashboardClient({ merchant }: { merchant: MerchantProfile }) {
  const { logout } = useTillFXAuth();
  const [tab, setTab] = useState<TabKey>('overview');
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

  // Shop form
  const [shopName, setShopName] = useState('');
  const [shopPayout, setShopPayout] = useState(merchant.walletAddress || '');
  const [settlementCurrency, setSettlementCurrency] = useState<'USDT' | 'CNGN'>('USDT');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supWallet, setSupWallet] = useState('');
  const [supMaxCngn, setSupMaxCngn] = useState('15000');

  // Altana session form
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
  const currentTabMeta = WORKSPACE_NAV.find((t) => t.key === tab) ?? WORKSPACE_NAV[0];

  const usdtBalanceNum = Number(altana?.balances?.usdt ?? 0);
  const cngnBalanceNum = Number(altana?.balances?.cngn ?? 0);
  const totalNgnEquivalent =
    altana?.balances && fxRate.usdtToCngn
      ? usdtBalanceNum * fxRate.usdtToCngn + cngnBalanceNum
      : null;

  function copyValue(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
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
        text: `Registered "${data.shop.name}" on Celo Mainnet TillFXRegistry${data.registryTxHash ? ` (${shortAddr(data.registryTxHash)})` : ''}.`,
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
        text: data.shop.paused ? `Paused "${shop.name}" payouts.` : `Resumed "${shop.name}" payouts.`,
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
        text: `Locked "${data.supplier.name}" on TillFXRegistry. Private Bill Portal is ready.`,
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
        text: data.supplier.active
          ? `Re-activated supplier "${sup.name}".`
          : `Revoked supplier "${sup.name}" on-chain.`,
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
        text: `Granted Altana session key on Celo Mainnet (${data.session.id}).`,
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

  function renderSidebarContent(closeDrawer?: () => void) {
    return (
      <div className="flex h-full flex-col justify-between">
        <div>
          {/* Brand Bar */}
          <div className="flex h-[70px] items-center justify-between border-b border-[var(--border)] px-5">
            <BrandLogo href="/" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
              Celo
            </span>
          </div>

          {/* Active Workspace Switcher Card */}
          <div className="px-4 pt-4">
            <button
              type="button"
              onClick={() => {
                setTab('shops');
                closeDrawer?.();
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border)] bg-[#fafaf7] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--brand)]/50"
            >
              <div className="min-w-0">
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Active Shop
                </p>
                <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                  {activeShop ? activeShop.name : 'Set up your first shop'}
                </p>
              </div>
              <Store className="h-4 w-4 shrink-0 text-[var(--brand)]" />
            </button>
          </div>

          {/* Primary Workspace Navigation */}
          <div className="px-3 pt-5">
            <p className="px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              Workspace
            </p>
            <nav className="mt-2 space-y-1">
              {WORKSPACE_NAV.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      closeDrawer?.();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand-hover)]'
                        : 'text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-[var(--brand)]' : 'text-[var(--muted)]'}`}
                      />
                      {item.label}
                    </span>
                    {item.key === 'shops' && shops.length > 0 && (
                      <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink)] shadow-2xs">
                        {shops.length}
                      </span>
                    )}
                    {item.key === 'guardrails' && liveSessionCount > 0 && (
                      <span className="rounded-md bg-[var(--brand)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {liveSessionCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Live Payment Tools */}
          <div className="px-3 pt-6">
            <p className="px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              Payment Tools
            </p>
            <div className="mt-2 space-y-1">
              <Link
                href="/till"
                onClick={closeDrawer}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <QrCode className="h-4 w-4 text-[var(--brand)]" />
                  QR Shop Till
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <Link
                href="/demo-shop"
                onClick={closeDrawer}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ShoppingBag className="h-4 w-4 text-[var(--brand)]" />
                  Demo Storefront
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <Link
                href="/proof"
                onClick={closeDrawer}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <FileCheck2 className="h-4 w-4 text-[var(--brand)]" />
                  On-Chain Proofs
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </Link>
            </div>
          </div>
        </div>

        {/* Account & Embedded Wallet Footer */}
        <div className="border-t border-[var(--border)] p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--ink)] font-display text-sm font-bold text-[var(--mint)]">
              {merchant.businessName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                {merchant.businessName}
              </p>
              <p className="truncate text-[11.5px] text-[var(--muted)]">{merchant.email}</p>
            </div>
          </div>

          {merchant.walletAddress && (
            <button
              type="button"
              onClick={() => copyValue('privy-wallet', merchant.walletAddress!)}
              className="mt-3 flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border)] bg-[#fafaf7] px-3 py-2 font-mono text-[11px] text-[var(--muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--ink)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5 text-[var(--brand)]" />
                {shortAddr(merchant.walletAddress)}
              </span>
              <span className="text-[10px] font-semibold text-[var(--brand)]">
                {copiedKey === 'privy-wallet' ? 'Copied' : 'Copy'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-white py-2 text-xs font-semibold text-[var(--muted)] transition-colors hover:border-[#f5d0cf] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#fafaf7] text-[var(--ink)]">
      {/* DESKTOP FIXED SIDEBAR */}
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 border-r border-[var(--border)] bg-white lg:block">
        {renderSidebarContent()}
      </aside>

      {/* MOBILE DRAWER */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#111514]/45 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div className="relative h-full w-[280px] bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 z-10 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--panel)]"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(() => setMobileNavOpen(false))}
          </div>
        </div>
      )}

      {/* MAIN APP COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* SLIM TOP CONTEXT HEADER */}
        <header className="sticky top-0 z-30 flex h-[70px] items-center justify-between gap-4 border-b border-[var(--border)] bg-[#fafaf7]/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open workspace navigation"
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-bold tracking-[-0.025em] text-[var(--ink)]">
                {currentTabMeta.label}
              </h1>
              <p className="hidden truncate text-xs text-[var(--muted)] sm:block">
                {currentTabMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {fxRate.usdtToCngn && (
              <div className="tnum hidden items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 font-mono text-xs sm:inline-flex">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                <span className="text-[var(--muted)]">1 USDT =</span>
                <strong className="font-semibold text-[var(--ink)]">
                  ₦{fxRate.usdtToCngn.toFixed(2)}
                </strong>
              </div>
            )}

            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--brand)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[var(--brand)] ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <Link
              href="/till"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--brand-hover)]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Collect Payment</span>
            </Link>
          </div>
        </header>

        {/* WORKSPACE CONTENT */}
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-7 sm:px-8">
          {/* Notice Banner */}
          {notice && (
            <div
              className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
                notice.type === 'ok'
                  ? 'border-[#b7e2d1] bg-[var(--brand-soft)] text-[var(--brand-hover)]'
                  : 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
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
                aria-label="Dismiss notice"
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Progressive Onboarding Prompt for Brand-New Accounts */}
              {!loading && shops.length === 0 && (
                <div className="rounded-[24px] border border-[#cde6db] bg-[var(--mint-panel)] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-widest text-[var(--brand)]">
                        Welcome, {merchant.businessName}
                      </p>
                      <h2 className="mt-1 font-display text-xl font-bold text-[var(--ink)]">
                        You&apos;re in — choose what you&apos;d like to set up first
                      </h2>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Name your shop whenever you&apos;re ready, or jump straight into QR checkout or Naira withdrawals.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('shops')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Create my shop
                      </button>
                      <Link
                        href="/till"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[var(--ink)] shadow-2xs hover:text-[var(--brand)]"
                      >
                        <QrCode className="h-3.5 w-3.5 text-[var(--brand)]" /> Open QR Till
                      </Link>
                      <button
                        type="button"
                        onClick={() => setTab('cashout')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[var(--ink)] shadow-2xs hover:text-[var(--brand)]"
                      >
                        <Building2 className="h-3.5 w-3.5 text-[var(--brand)]" /> Withdraw to Bank
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TOP EXECUTIVE BALANCE + FX/WALLET GRID */}
              <div className="grid gap-6 xl:grid-cols-12">
                {/* Left 8 Cols — Deep Forest Executive Treasury Card */}
                <div className="flex flex-col justify-between rounded-[24px] bg-[#06211a] p-6 text-white shadow-[0_18px_45px_rgba(6,33,26,0.16)] sm:p-7 xl:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-white/75">
                      <Wallet className="h-4 w-4 text-[var(--mint)]" />
                      Altana Smart Treasury · Celo Mainnet
                    </span>

                    {altana?.walletAddress && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyValue('altana-addr', altana.walletAddress!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-mono text-[11px] text-white/85 transition-colors hover:bg-white/15"
                        >
                          {shortAddr(altana.walletAddress)}
                          {copiedKey === 'altana-addr' ? (
                            <Check className="h-3 w-3 text-[var(--mint)]" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-75" />
                          )}
                        </button>
                        {altana.explorerUrl && (
                          <a
                            href={altana.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label="Open Altana Explorer"
                            className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-[var(--mint)] transition-colors hover:bg-white/20"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Headline Combined Treasury Value */}
                  <div className="mt-6">
                    <p className="text-xs font-medium text-white/60">Total Treasury Value (Est. NGN)</p>
                    <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                      <p className="tnum font-display text-4xl font-bold tracking-[-0.03em] text-white sm:text-[42px]">
                        {totalNgnEquivalent !== null ? formatNgn(totalNgnEquivalent) : loading ? 'Syncing…' : '₦0.00'}
                      </p>
                      <span className="tnum rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-[var(--mint)]">
                        {formatUsd(altana?.balances?.usdt)} USDT
                      </span>
                    </div>
                  </div>

                  {/* 3 Formatted Asset Breakdown Cards */}
                  <div className="mt-6 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5">
                      <p className="text-[11px] text-white/60">USDT Balance</p>
                      <p className="tnum mt-1 font-display text-xl font-bold text-white">
                        {formatUsd(altana?.balances?.usdt)}
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-[var(--mint)]">Dollar Hedge</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5">
                      <p className="text-[11px] text-white/60">cNGN Balance</p>
                      <p className="tnum mt-1 font-display text-xl font-bold text-white">
                        {formatNgn(altana?.balances?.cngn)}
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-white/60">Celo Naira</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5">
                      <p className="text-[11px] text-white/60">CELO Gas Reserve</p>
                      <p className="tnum mt-1 font-display text-xl font-bold text-white">
                        {altana?.balances ? `${Number(altana.balances.celo).toFixed(3)}` : '—'}
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-[var(--gold)]">Mainnet Gas</p>
                    </div>
                  </div>

                  {/* Primary Action Row */}
                  <div className="mt-6 flex flex-wrap gap-2.5">
                    <Link
                      href="/till"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#17946f]"
                    >
                      <QrCode className="h-3.5 w-3.5" /> Collect via QR Till
                    </Link>
                    <button
                      type="button"
                      onClick={() => setTab('cashout')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/12 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Withdraw to Bank
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('guardrails')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/12 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Spend Guardrails
                    </button>
                  </div>
                </div>

                {/* Right 4 Cols — Personal Wallet + Live Textile FX */}
                <div className="flex flex-col gap-5 xl:col-span-4">
                  {/* Personal Embedded Wallet Card */}
                  <div className="rounded-[24px] border border-[var(--border)] bg-white p-5 shadow-[0_4px_20px_rgba(17,21,20,0.025)]">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Your Celo Wallet
                      </p>
                      <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                        Privy EVM
                      </span>
                    </div>
                    {merchant.walletAddress ? (
                      <>
                        <p className="mt-3 font-mono text-sm font-semibold text-[var(--ink)]">
                          {shortAddr(merchant.walletAddress)}
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          Auto-created on sign-in for {merchant.email}.
                        </p>
                        <button
                          type="button"
                          onClick={() => copyValue('overview-wallet', merchant.walletAddress!)}
                          className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[#fafaf7] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                        >
                          {copiedKey === 'overview-wallet' ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[var(--brand)]" /> Copied address
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-[var(--brand)]" /> Copy wallet address
                            </>
                          )}
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-xs text-[var(--muted)]">
                        Sign in with Google, Email, or Wallet via Privy to provision your embedded
                        Celo EVM address automatically.
                      </p>
                    )}
                  </div>

                  {/* Live Textile FX Card */}
                  <div className="flex-1 rounded-[24px] border border-[var(--border)] bg-white p-5 shadow-[0_4px_20px_rgba(17,21,20,0.025)]">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Live Textile FX
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)]">
                        <ShieldCheck className="h-3.5 w-3.5" /> 5-Layer Guard
                      </span>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-[var(--muted)]">1 USDT → cNGN</span>
                        <span className="tnum font-display text-2xl font-bold text-[var(--brand)]">
                          {fxRate.usdtToCngn ? `₦${fxRate.usdtToCngn.toFixed(2)}` : '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-3">
                        <span className="text-xs text-[var(--muted)]">cNGN → USDT</span>
                        <span className="tnum font-mono text-sm font-semibold text-[var(--ink)]">
                          {fxRate.cngnToUsdt ? `₦${fxRate.cngnToUsdt.toFixed(2)}` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 UNIFIED KPI STAT CARDS */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setTab('shops')}
                  className="group flex cursor-pointer items-center justify-between rounded-[20px] border border-[var(--border)] bg-white p-5 text-left transition-colors hover:border-[var(--brand)]/60"
                >
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">Registered Shops</p>
                    <p className="tnum mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                      {shops.length}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--brand)]">
                      {shops.length === 0 ? 'Create your shop →' : 'Manage shops →'}
                    </p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                    <Store className="h-5 w-5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('shops')}
                  className="group flex cursor-pointer items-center justify-between rounded-[20px] border border-[var(--border)] bg-white p-5 text-left transition-colors hover:border-[var(--brand)]/60"
                >
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">Verified Suppliers</p>
                    <p className="tnum mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                      {suppliers.length}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--brand)]">
                      {suppliers.length === 0 ? 'Lock a payee →' : 'Open bill portals →'}
                    </p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                    <Users className="h-5 w-5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('guardrails')}
                  className="group flex cursor-pointer items-center justify-between rounded-[20px] border border-[var(--border)] bg-white p-5 text-left transition-colors hover:border-[var(--brand)]/60"
                >
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">Active Session Keys</p>
                    <p className="tnum mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                      {liveSessionCount}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--brand)]">
                      {liveSessionCount === 0 ? 'Grant spend cap →' : 'Inspect guardrails →'}
                    </p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                    <KeyRound className="h-5 w-5" />
                  </span>
                </button>

                <Link
                  href="/demo-shop"
                  className="group flex items-center justify-between rounded-[20px] border border-[var(--border)] bg-white p-5 transition-colors hover:border-[var(--brand)]/60"
                >
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)]">2-Line Store Embed</p>
                    <p className="mt-1 font-display text-xl font-bold text-[var(--ink)]">
                      checkout.js
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)]">
                      Open demo shop <ArrowUpRight className="h-3.5 w-3.5" />
                    </p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--sand-panel)] text-[var(--ink)]">
                    <ShoppingBag className="h-5 w-5 text-[var(--brand)]" />
                  </span>
                </Link>
              </div>

              {/* RECENT ON-CHAIN ACTIVITY LEDGER */}
              <div className="rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_4px_20px_rgba(17,21,20,0.025)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                      Recent On-Chain Activity
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Verified Celo Mainnet transactions tagged with ERC-8021 attribution.
                    </p>
                  </div>
                  <Link
                    href="/proof"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
                  >
                    Full proof ledger <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {proofs.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[#fafaf7] p-8 text-center">
                    <p className="text-sm font-semibold text-[var(--ink)]">No on-chain activity yet</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Register a shop, lock a supplier, or run a live checkout to populate your verified Celo ledger.
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                          <th className="pb-3 pr-4">Type</th>
                          <th className="pb-3 pr-4">Activity</th>
                          <th className="pb-3 pr-4">Amount / Tag</th>
                          <th className="pb-3 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {proofs.slice(0, 6).map((p) => (
                          <tr key={p.id} className="hover:bg-[#fafaf7]">
                            <td className="py-3.5 pr-4">
                              <span className="inline-flex rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                                {kindBadgeLabel(p.kind)}
                              </span>
                            </td>
                            <td className="py-3.5 pr-4 font-medium text-[var(--ink)]">{p.label}</td>
                            <td className="tnum py-3.5 pr-4 font-mono text-[var(--muted)]">
                              {p.amountLabel ?? p.attributionTag}
                            </td>
                            <td className="py-3.5 text-right">
                              <a
                                href={`https://celoscan.io/tx/${p.txHash}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--brand)] hover:underline"
                              >
                                {shortAddr(p.txHash)} <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 2: SHOPS & SUPPLIERS ==================== */}
          {tab === 'shops' && (
            <div className="grid gap-6 xl:grid-cols-12">
              {/* Left 5 Cols — Shops & Registration */}
              <div className="space-y-6 rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_4px_20px_rgba(17,21,20,0.025)] xl:col-span-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--ink)]">Your Shops</h2>
                    <p className="text-xs text-[var(--muted)]">
                      Anchored on TillFXRegistry for Confirmation of Payee.
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--panel)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--ink)]">
                    {shops.length} active
                  </span>
                </div>

                {shops.length > 0 && (
                  <div className="space-y-2.5">
                    {shops.map((shop) => {
                      const selected = shop.id === activeShop?.id;
                      return (
                        <div
                          key={shop.id}
                          onClick={() => setSelectedShopId(shop.id)}
                          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                            selected
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50 shadow-2xs'
                              : 'border-[var(--border)] bg-[#fafaf7] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[var(--ink)]">{shop.name}</p>
                              <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                                {shortAddr(shop.payoutAddress)} · Settle {shop.settlementCurrency}
                              </p>
                              {shop.registryTxHash && (
                                <a
                                  href={`https://celoscan.io/tx/${shop.registryTxHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--brand)] hover:underline"
                                >
                                  Verified on Celoscan <ExternalLink className="h-3 w-3" />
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
                              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                                shop.paused
                                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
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

                {/* Properly Labeled Register Shop Form */}
                <form
                  onSubmit={handleCreateShop}
                  className="space-y-4 border-t border-[var(--border)] pt-5"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink)]">Register a New Shop</h3>
                    <p className="text-xs text-[var(--muted)]">
                      Locks your verified business payout address on Celo Mainnet.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="shop-name" className="block text-xs font-semibold text-[var(--ink)]">
                      Business / Shop Name
                    </label>
                    <input
                      id="shop-name"
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Lagos Craft Roasters"
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                    />
                  </div>

                  <div>
                    <label htmlFor="shop-payout" className="block text-xs font-semibold text-[var(--ink)]">
                      Treasury Payout Address (Celo)
                    </label>
                    <input
                      id="shop-payout"
                      required
                      value={shopPayout}
                      onChange={(e) => setShopPayout(e.target.value)}
                      placeholder="0x..."
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[var(--ink)]">
                      Treasury Settlement Currency
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSettlementCurrency('USDT')}
                        className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                          settlementCurrency === 'USDT'
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)]/70'
                            : 'border-[var(--border)] bg-[#fafaf7] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[var(--ink)]">Hold USDT</p>
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">Dollar hedge</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettlementCurrency('CNGN')}
                        className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                          settlementCurrency === 'CNGN'
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)]/70'
                            : 'border-[var(--border)] bg-[#fafaf7] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[var(--ink)]">Hold cNGN</p>
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">Celo Naira</p>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy === 'create-shop'}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {busy === 'create-shop' ? 'Anchoring on Celo Mainnet…' : 'Register Shop On-Chain'}
                  </button>
                </form>
              </div>

              {/* Right 7 Cols — Verified Suppliers */}
              <div className="space-y-6 rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_4px_20px_rgba(17,21,20,0.025)] xl:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                      Verified Local Suppliers
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Lock supplier wallets on-chain. AI bill-pay can never send funds anywhere else.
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
                      className="space-y-4 rounded-2xl border border-[var(--border)] bg-[#fafaf7] p-5"
                    >
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="sup-name" className="block text-xs font-semibold text-[var(--ink)]">
                            Supplier Business Name
                          </label>
                          <input
                            id="sup-name"
                            required
                            value={supName}
                            onChange={(e) => setSupName(e.target.value)}
                            placeholder="e.g. Kano Beans Ltd"
                            className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                          />
                        </div>

                        <div>
                          <label htmlFor="sup-cap" className="block text-xs font-semibold text-[var(--ink)]">
                            Auto-Pay Limit (cNGN)
                          </label>
                          <div className="mt-1.5 flex items-center rounded-xl border border-[var(--border-strong)] bg-white px-3.5 focus-within:border-[var(--brand)]">
                            <span className="font-mono text-sm font-semibold text-[var(--muted)]">₦</span>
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
                          <p className="mt-1 text-[11px] text-[var(--muted)]">
                            Bills above this pause for manual owner approval.
                          </p>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="sup-wallet" className="block text-xs font-semibold text-[var(--ink)]">
                          Independent Supplier Celo Wallet
                        </label>
                        <input
                          id="sup-wallet"
                          required
                          value={supWallet}
                          onChange={(e) => setSupWallet(e.target.value)}
                          placeholder="0x... (locked permanently on TillFXRegistry)"
                          className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy === 'add-supplier'}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50"
                      >
                        <Lock className="h-4 w-4" />
                        {busy === 'add-supplier'
                          ? 'Locking Supplier on TillFXRegistry…'
                          : 'Lock Verified Supplier & Generate Private Bill Link'}
                      </button>
                    </form>

                    <div className="space-y-3">
                      {activeSuppliers.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[#fafaf7] p-8 text-center">
                          <Users className="mx-auto h-6 w-6 text-[var(--muted)]" />
                          <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                            No verified suppliers locked yet
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            Add your first supplier above to generate their scam-proof 5-Layer Bill Portal.
                          </p>
                        </div>
                      ) : (
                        activeSuppliers.map((sup) => (
                          <div
                            key={sup.id}
                            className="rounded-2xl border border-[var(--border)] bg-[#fafaf7] p-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold text-[var(--ink)]">{sup.name}</p>
                                <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                                  Locked wallet: {shortAddr(sup.payoutAddress)}
                                </p>
                                <p className="tnum mt-1 text-xs text-[var(--muted)]">
                                  Auto-pay ceiling:{' '}
                                  <strong className="font-mono text-[var(--ink)]">
                                    {fmtMinor(sup.maxAutoPayCngnMinor, 'cNGN')}
                                  </strong>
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

                            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3 text-xs">
                              <Link
                                href={`/bill/${sup.billToken}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--ink)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--brand)]"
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
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-white px-3 py-1.5 font-medium text-[var(--ink)] hover:border-[var(--brand)]"
                              >
                                <Copy className="h-3.5 w-3.5 text-[var(--brand)]" />
                                {copiedKey === sup.id ? 'Copied!' : 'Copy Bill Link'}
                              </button>
                              <button
                                type="button"
                                disabled={busy === `sup-${sup.id}`}
                                onClick={() => void handleToggleSupplier(sup)}
                                className={`ml-auto cursor-pointer rounded-lg border px-3 py-1.5 font-semibold ${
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
                  <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[#fafaf7] p-8 text-center text-sm text-[var(--muted)]">
                    Create your first shop on the left to start locking verified local suppliers.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 3: ALTANA GUARDRAILS ==================== */}
          {tab === 'guardrails' && (
            <div className="grid gap-6 xl:grid-cols-12">
              {/* Left 6 Cols — Human-Readable Visual Security Policy */}
              <div className="space-y-6 rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_4px_20px_rgba(17,21,20,0.025)] xl:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                      Scoped Agent Spend Policy
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Enforced directly by Altana EIP-7702 on Celo Mainnet.
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 font-mono text-[10.5px] font-semibold text-[var(--brand)]">
                    EIP-7702
                  </span>
                </div>

                {/* Visual Permission Rows (Zero Raw Code Dump) */}
                <div className="space-y-2.5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    On-Chain Contract Permissions
                  </p>
                  {GUARDRAIL_PERMISSIONS.map((perm) => (
                    <div
                      key={perm.title}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                        perm.allowed
                          ? 'border-[var(--border)] bg-[#fafaf7]'
                          : 'border-[#f5d0cf] bg-[var(--danger-soft)]/60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                          perm.allowed
                            ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {perm.allowed ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                        ) : (
                          <Ban className="h-3.5 w-3.5" strokeWidth={2.4} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--ink)]">{perm.title}</p>
                          <span
                            className={`font-mono text-[10px] font-semibold uppercase ${
                              perm.allowed ? 'text-[var(--brand)]' : 'text-[var(--danger)]'
                            }`}
                          >
                            {perm.allowed ? 'Allowed' : 'Blocked'}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                          {perm.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Prefixed Cap Form */}
                {activeShop ? (
                  <form
                    onSubmit={handleGrantSession}
                    className="space-y-4 border-t border-[var(--border)] pt-5"
                  >
                    <div className="grid gap-3.5 sm:grid-cols-3">
                      <div>
                        <label htmlFor="cap-usdt" className="block text-xs font-semibold text-[var(--ink)]">
                          Weekly USDT Cap
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[var(--border-strong)] bg-white px-3 focus-within:border-[var(--brand)]">
                          <span className="font-mono text-sm text-[var(--muted)]">$</span>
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
                        <label htmlFor="cap-cngn" className="block text-xs font-semibold text-[var(--ink)]">
                          Weekly cNGN Cap
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[var(--border-strong)] bg-white px-3 focus-within:border-[var(--brand)]">
                          <span className="font-mono text-sm text-[var(--muted)]">₦</span>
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
                        <label htmlFor="cap-days" className="block text-xs font-semibold text-[var(--ink)]">
                          Expiry Window
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[var(--border-strong)] bg-white px-3 focus-within:border-[var(--brand)]">
                          <input
                            id="cap-days"
                            type="number"
                            min="1"
                            max="30"
                            value={durationDays}
                            onChange={(e) => setDurationDays(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 font-mono text-sm text-[var(--ink)] outline-none"
                          />
                          <span className="text-xs text-[var(--muted)]">days</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy === 'grant-session'}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
                    >
                      <KeyRound className="h-4 w-4" />
                      {busy === 'grant-session'
                        ? 'Granting Altana Session on Celo…'
                        : 'Grant Scoped Altana Session Key'}
                    </button>
                  </form>
                ) : (
                  <p className="rounded-xl bg-[#fafaf7] p-4 text-xs text-[var(--muted)]">
                    Register a shop in <strong>Shops &amp; Suppliers</strong> first to grant a scoped session key.
                  </p>
                )}
              </div>

              {/* Right 6 Cols — Active & Historical Session Keys */}
              <div className="space-y-5 rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_4px_20px_rgba(17,21,20,0.025)] xl:col-span-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                      Session Keys ({activeSessions.length})
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Revoke any active agent key on-chain in 1 transaction.
                    </p>
                  </div>
                  {altana?.walletAddress && (
                    <span className="rounded-full bg-[#fafaf7] px-3 py-1 font-mono text-[11px] text-[var(--muted)]">
                      {shortAddr(altana.walletAddress)}
                    </span>
                  )}
                </div>

                {activeSessions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[#fafaf7] px-6 py-12 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
                      <KeyRound className="h-5 w-5" />
                    </span>
                    <p className="mt-4 font-display text-base font-bold text-[var(--ink)]">
                      No active session keys yet
                    </p>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--muted)]">
                      Grant a scoped session key on the left so your supplier bill-pay agent can
                      settle verified invoices autonomously within strict weekly USDT &amp; cNGN caps.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeSessions.map((ses) => (
                      <div
                        key={ses.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[#fafaf7] p-4 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[var(--ink)]">{ses.id}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                ses.status === 'active'
                                  ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                                  : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              }`}
                            >
                              {ses.status}
                            </span>
                          </div>
                          <p className="tnum mt-1.5 font-mono text-[var(--muted)]">
                            {fmtMinor(ses.weeklyUsdtCapMinor, 'USDT')}/wk ·{' '}
                            {fmtMinor(ses.weeklyCngnCapMinor, 'cNGN')}/wk · Exp{' '}
                            {new Date(ses.expiry * 1000).toLocaleDateString()}
                          </p>
                          {ses.grantTxHash && (
                            <a
                              href={`https://celoscan.io/tx/${ses.grantTxHash}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 font-mono font-medium text-[var(--brand)] hover:underline"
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
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-2 font-semibold text-[var(--danger)] transition-colors hover:bg-red-100"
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

          {/* ==================== TAB 4: BANK CASH-OUT ==================== */}
          {tab === 'cashout' && <SwitchCashoutPanel />}
        </main>
      </div>
    </div>
  );
}
