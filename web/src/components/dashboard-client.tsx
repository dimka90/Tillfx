'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Wallet,
} from 'lucide-react';
import { SwitchCashoutPanel } from '@/components/switch-cashout-panel';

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

function fmtMinor(minor: string, suffix: string) {
  const num = Number(BigInt(minor)) / 1e6;
  return `${num.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${suffix}`;
}

function shortAddr(addr: string) {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function DashboardClient() {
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

  // Forms
  const [shopName, setShopName] = useState('');
  const [shopPayout, setShopPayout] = useState('');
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
          ? `Shop "${data.shop.name}" registered on Celo Mainnet TillFXRegistry!`
          : `Shop "${data.shop.name}" created locally (${data.onChainWarning ?? 'deploy TillFXRegistry to anchor on-chain'}).`,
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
          : `Supplier "${data.supplier.name}" verified & bill link generated.`,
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
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">
      {/* Status banner */}
      {notice && (
        <div
          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--accent)]'
              : 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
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

      {/* Top Metrics: Live Treasury + Textile FX */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
              <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" /> Altana Smart Wallet
            </span>
            {altana?.explorerUrl && (
              <a
                href={altana.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-[var(--accent)] hover:underline"
              >
                Explorer <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <p className="mt-2 font-mono text-sm text-white">
            {altana?.walletAddress ? shortAddr(altana.walletAddress) : 'Add AGENT_PRIVATE_KEY to .env'}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 text-xs">
            <div>
              <span className="block text-[var(--muted)]">USD₮</span>
              <span className="font-mono font-semibold text-white">
                {altana?.balances?.usdt ?? '—'}
              </span>
            </div>
            <div>
              <span className="block text-[var(--muted)]">cNGN</span>
              <span className="font-mono font-semibold text-white">
                {altana?.balances?.cngn ?? '—'}
              </span>
            </div>
            <div>
              <span className="block text-[var(--muted)]">CELO</span>
              <span className="font-mono font-semibold text-white">
                {altana?.balances ? Number(altana.balances.celo).toFixed(3) : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="font-semibold uppercase tracking-wider">Live Textile FX (Celo 42220)</span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="flex cursor-pointer items-center gap-1 text-[var(--accent)] hover:underline"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--muted)]">1 USD₮ → cNGN</span>
              <span className="font-mono font-semibold text-[var(--accent)]">
                {fxRate.usdtToCngn ? `₦${fxRate.usdtToCngn.toFixed(2)}` : 'Loading…'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--muted)]">cNGN → USD₮</span>
              <span className="font-mono font-semibold text-white">
                {fxRate.cngnToUsdt ? `₦${fxRate.cngnToUsdt.toFixed(2)}` : 'Loading…'}
              </span>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-[var(--muted)]">
            Live RFQ market-maker quotes via <code className="text-white">api.textilecredit.com/v2</code>
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--warn)]">
            <Lock className="h-3.5 w-3.5" /> On-Chain Safety Invariants
          </p>
          <ul className="mt-3 space-y-1.5 text-xs text-[var(--muted)]">
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>AI has zero money-moving tools</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>Payee addresses locked in TillFXRegistry</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
              <span>Raw USD₮.transfer() blocked by Altana</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Main Grid: Shop Onboarding + Altana Session Policy */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Shop Registry */}
        <div className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Store className="h-5 w-5 text-[var(--accent)]" /> Shop &amp; Confirmation of Payee
            </h2>
            <span className="font-mono text-xs text-[var(--muted)]">{shops.length} registered</span>
          </div>

          {shops.length > 0 && (
            <div className="space-y-2">
              {shops.map((shop) => {
                const selected = shop.id === activeShop?.id;
                return (
                  <div
                    key={shop.id}
                    onClick={() => setSelectedShopId(shop.id)}
                    className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                        : 'border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--muted)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{shop.name}</p>
                        <p className="font-mono text-xs text-[var(--muted)]">
                          Payout: {shortAddr(shop.payoutAddress)} · Settle in {shop.settlementCurrency}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy === `pause-${shop.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleShopPause(shop);
                        }}
                        className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          shop.paused
                            ? 'border-[var(--accent)]/40 text-[var(--accent)]'
                            : 'border-[var(--warn)]/40 text-[var(--warn)]'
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

          <form onSubmit={handleCreateShop} className="space-y-3 border-t border-[var(--border)] pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Register New Shop
            </p>
            <input
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Shop name (e.g. Lagos Roast Coffee)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--accent)]"
            />
            <input
              required
              value={shopPayout}
              onChange={(e) => setShopPayout(e.target.value)}
              placeholder="Verified payout Celo wallet (0x...)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[var(--accent)]"
            />
            <div className="flex items-center justify-between gap-3">
              <select
                value={settlementCurrency}
                onChange={(e) => setSettlementCurrency(e.target.value as 'USDT' | 'CNGN')}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="USDT">Hold Treasury in USD₮ (Hedge Naira)</option>
                <option value="CNGN">Hold Treasury in cNGN (Naira)</option>
              </select>
              <button
                type="submit"
                disabled={busy === 'create-shop'}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> {busy === 'create-shop' ? 'Saving…' : 'Register Shop'}
              </button>
            </div>
          </form>
        </div>

        {/* Altana Session Key Controls */}
        <div className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <KeyRound className="h-5 w-5 text-[var(--warn)]" /> Altana Session Key Guardrails
            </h2>
            <span className="rounded bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">
              EIP-7702 · On-Chain Enforced
            </span>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Strict Contract Allowlist
            </p>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-white/90">
              {(altana?.allowlist ?? []).map((item) => (
                <li key={item} className="truncate">
                  • {item}
                </li>
              ))}
            </ul>
          </div>

          {activeShop ? (
            <form onSubmit={handleGrantSession} className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-[var(--muted)]">
                Weekly USD₮ Cap
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={weeklyUsdtCap}
                  onChange={(e) => setWeeklyUsdtCap(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm text-white"
                />
              </label>
              <label className="text-xs text-[var(--muted)]">
                Weekly cNGN Cap
                <input
                  type="number"
                  step="500"
                  min="500"
                  value={weeklyCngnCap}
                  onChange={(e) => setWeeklyCngnCap(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm text-white"
                />
              </label>
              <label className="text-xs text-[var(--muted)]">
                Expiry (Days)
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm text-white"
                />
              </label>
              <button
                type="submit"
                disabled={busy === 'grant-session'}
                className="sm:col-span-3 cursor-pointer rounded-xl bg-[var(--warn)] px-4 py-2.5 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                {busy === 'grant-session'
                  ? 'Granting Altana Session on Celo Mainnet…'
                  : 'Grant Scoped Altana Session Key'}
              </button>
            </form>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              Create a shop on the left to grant an Altana session key for its AI agent.
            </p>
          )}

          {activeSessions.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              {activeSessions.map((ses) => (
                <div
                  key={ses.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-white">{ses.id}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          ses.status === 'active'
                            ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                            : 'bg-[var(--danger)]/15 text-[var(--danger)]'
                        }`}
                      >
                        {ses.status}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[var(--muted)]">
                      Cap: {fmtMinor(ses.weeklyUsdtCapMinor, 'USD₮')}/wk ·{' '}
                      {fmtMinor(ses.weeklyCngnCapMinor, 'cNGN')}/wk · Exp{' '}
                      {new Date(ses.expiry * 1000).toLocaleDateString()}
                    </p>
                    {ses.grantTxHash && (
                      <a
                        href={`https://celoscan.io/tx/${ses.grantTxHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-mono text-[var(--accent)] hover:underline"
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
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-1.5 font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/20"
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
      </section>

      {/* Verified Suppliers & Private Bill Links */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">
              Verified Local Suppliers (On-Chain Confirmation of Payee)
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Suppliers submit Naira bills via their private link. Payouts only ever go to the locked Celo address below.
            </p>
          </div>
          {activeShop && (
            <span className="font-mono text-xs text-[var(--accent)]">Shop: {activeShop.name}</span>
          )}
        </div>

        {activeShop ? (
          <>
            <form
              onSubmit={handleAddSupplier}
              className="mt-4 grid gap-3 border-b border-[var(--border)] pb-5 md:grid-cols-4"
            >
              <input
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Supplier name (e.g. Kano Beans Ltd)"
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-white outline-none focus:border-[var(--accent)]"
              />
              <input
                required
                value={supWallet}
                onChange={(e) => setSupWallet(e.target.value)}
                placeholder="Independent supplier Celo wallet (0x...)"
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-[var(--accent)]"
              />
              <input
                required
                type="number"
                min="0"
                step="500"
                value={supMaxCngn}
                onChange={(e) => setSupMaxCngn(e.target.value)}
                placeholder="Auto-pay cap (cNGN)"
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-mono text-sm text-white outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={busy === 'add-supplier'}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> {busy === 'add-supplier' ? 'Locking…' : 'Lock Supplier'}
              </button>
            </form>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {activeSuppliers.length === 0 ? (
                <p className="text-sm text-[var(--muted)]">
                  No verified suppliers yet. Add an independent Celo wallet above to generate a private supplier bill link.
                </p>
              ) : (
                activeSuppliers.map((sup) => (
                  <div
                    key={sup.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{sup.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                          Locked cNGN wallet: {shortAddr(sup.payoutAddress)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                          Auto-pay ceiling:{' '}
                          <span className="font-mono text-white">
                            {fmtMinor(sup.maxAutoPayCngnMinor, 'cNGN')}
                          </span>{' '}
                          (above asks owner)
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
                          sup.active
                            ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                            : 'bg-[var(--danger)]/15 text-[var(--danger)]'
                        }`}
                      >
                        {sup.active ? 'Verified' : 'Revoked'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => copyBillLink(sup)}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-white hover:border-[var(--accent)]"
                      >
                        <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
                        {copiedId === sup.id ? 'Copied Bill Link!' : 'Copy Private Bill Link'}
                      </button>
                      <a
                        href={`/bill/${sup.billToken}`}
                        className="flex items-center gap-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-2.5 py-1.5 font-medium text-[var(--accent)] hover:opacity-90"
                      >
                        Open Bill Portal <ExternalLink className="h-3 w-3" />
                      </a>

                      <button
                        type="button"
                        disabled={busy === `sup-${sup.id}`}
                        onClick={() => void handleToggleSupplier(sup)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-medium ${
                          sup.active
                            ? 'border-[var(--danger)]/40 text-[var(--danger)]'
                            : 'border-[var(--accent)]/40 text-[var(--accent)]'
                        }`}
                      >
                        {sup.active ? 'Revoke Supplier' : 'Re-activate'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">Register a shop above first.</p>
        )}
      </section>

      {/* Direct Nigerian Bank Cash-Out (Switch celo:usdt) */}
      <SwitchCashoutPanel />
    </div>
  );
}
