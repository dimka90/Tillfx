'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { AgentChatPanel } from '@/components/agent-chat-panel';
import { SwitchCashoutPanel } from '@/components/switch-cashout-panel';
import { WorkspaceShell } from '@/components/workspace-shell';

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
  revokedAt?: string | null;
}

type GuardrailModalState =
  | null
  | { phase: 'running'; action: 'grant' | 'revoke'; detail: string }
  | {
      phase: 'done';
      action: 'grant' | 'revoke';
      title: string;
      subtitle: string;
      txHash: string | null;
      summaryRows: Array<{ label: string; value: string }>;
    }
  | { phase: 'error'; action: 'grant' | 'revoke'; text: string };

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
  recipient?: string;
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

function cleanActivityLabel(label: string): string {
  const cleaned = label
    .replace(/\s*\((?:tagged_eoa|altana_session|Confirmation of Payee)\)/gi, '')
    .replace(/\s+at\s+0x[a-fA-F0-9]{10,}/g, '')
    .replace(/\s+on\s+TillFXRegistry/gi, '')
    .replace(/\s+on\s+Celo\s+Mainnet/gi, '')
    .replace(/"([^"]+)"/g, '$1')
    .replace(/\((\d+\.\d{3,})\)/g, (_, num) => `($${Number(num).toFixed(2)})`)
    .trim();

  const paidMatch = cleaned.match(/^Paid\s+verified\s+supplier\s+(.+?)\s+[\d,.]+\s*cNGN$/i);
  if (paidMatch) return `Paid ${paidMatch[1].trim()}`;

  const lockedMatch = cleaned.match(/^Locked\s+(?:verified\s+)?supplier\s+(.+)$/i);
  if (lockedMatch) return `Verified supplier · ${lockedMatch[1].trim()}`;

  const shopMatch = cleaned.match(/^(?:Registered|Anchored)\s+shop\s+(.+)$/i);
  if (shopMatch) return `Shop registered · ${shopMatch[1].trim()}`;

  const swapMatch = cleaned.match(/^Textile\s+FX\s+swap\s+(.+)$/i);
  if (swapMatch) return `Converted ${swapMatch[1].trim()}`;

  if (/^Revoked\s+Altana\s+session\s+key\s+ses_/i.test(cleaned)) {
    return 'Revoked Altana session key (1-tx kill switch)';
  }

  return cleaned;
}

function formatActivityAmount(item: ProofItem): { text: string; isOutgoing: boolean } | null {
  if (!item.amountLabel) return null;
  const raw = item.amountLabel.trim();
  const isOutgoing = item.kind === 'cngn_payout' || raw.startsWith('-');
  if (item.kind === 'cngn_payout' && !raw.startsWith('-')) {
    const cleaned = raw.replace(/^₦/, '');
    return { text: `-₦${cleaned}`, isOutgoing: true };
  }
  return { text: raw, isOutgoing };
}

function formatFullReceiptDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getActivityMeta(kind: string) {
  switch (kind) {
    case 'x402_checkout':
    case 'switch_ramp':
      return {
        Icon: ArrowDownLeft,
        tileClass: 'bg-[#e7f5ee] text-[var(--brand)]',
        typeLabel: kind === 'x402_checkout' ? 'Customer checkout (x402)' : 'Bank transfer deposit',
      };
    case 'cngn_payout':
      return {
        Icon: ArrowUpRight,
        tileClass: 'bg-[#f1f4f2] text-[var(--ink)]',
        typeLabel: 'Supplier payout',
      };
    case 'textile_swap':
      return {
        Icon: ArrowLeftRight,
        tileClass: 'bg-[#f1f4f2] text-[var(--ink)]',
        typeLabel: 'Currency conversion (Textile FX)',
      };
    case 'altana_grant':
    case 'altana_revoke':
      return {
        Icon: KeyRound,
        tileClass: 'bg-[#f1f4f2] text-[var(--ink)]',
        typeLabel: kind === 'altana_grant' ? 'Agent session granted' : 'Agent session revoked',
      };
    case 'shop_register':
      return {
        Icon: Store,
        tileClass: 'bg-[#f1f4f2] text-[var(--ink)]',
        typeLabel: 'Shop verification',
      };
    case 'supplier_register':
      return {
        Icon: Lock,
        tileClass: 'bg-[#f1f4f2] text-[var(--ink)]',
        typeLabel: 'Verified supplier locked',
      };
    default:
      return {
        Icon: ShieldCheck,
        tileClass: 'bg-[#f1f4f2] text-[#525c59]',
        typeLabel: 'On-chain verification',
      };
  }
}

export function DashboardClient({
  merchant,
  initialTab = 'dashboard',
  initialAgentView = 'chat',
}: {
  merchant: MerchantProfile;
  initialTab?: TabKey;
  initialAgentView?: 'chat' | 'guardrails';
}) {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [agentView, setAgentView] = useState<'chat' | 'guardrails'>(initialAgentView);

  const syncUrlParams = useCallback(
    (nextTab: TabKey, nextView?: 'chat' | 'guardrails') => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      if (nextTab === 'dashboard') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', nextTab);
      }
      if (nextTab === 'agent' && nextView === 'guardrails') {
        url.searchParams.set('view', 'guardrails');
      } else {
        url.searchParams.delete('view');
      }
      const target = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (target !== current) {
        window.history.pushState({ tab: nextTab, view: nextView ?? 'chat' }, '', target);
      }
    },
    [],
  );

  const selectTab = useCallback(
    (next: TabKey, nextView?: 'chat' | 'guardrails') => {
      setTab(next);
      if (nextView) {
        setAgentView(nextView);
      }
      syncUrlParams(next, nextView ?? (next === 'agent' ? agentView : undefined));
    },
    [agentView, syncUrlParams],
  );

  const selectAgentView = useCallback(
    (nextView: 'chat' | 'guardrails') => {
      setAgentView(nextView);
      syncUrlParams('agent', nextView);
    },
    [syncUrlParams],
  );

  useEffect(() => {
    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      const rawTab = params.get('tab') ?? 'dashboard';
      const valid: TabKey =
        rawTab === 'cashout' || rawTab === 'agent' || rawTab === 'shop'
          ? rawTab
          : 'dashboard';
      setTab(valid);
      setAgentView(params.get('view') === 'guardrails' ? 'guardrails' : 'chat');
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [activityPage, setActivityPage] = useState(1);
  const [selectedReceipt, setSelectedReceipt] = useState<ProofItem | null>(null);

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
  const [notice, setNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
    txHash?: string | null;
  } | null>(null);
  const [guardrailModal, setGuardrailModal] = useState<GuardrailModalState>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!notice || notice.type !== 'ok') return;
    const id = window.setTimeout(() => setNotice(null), 6500);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!guardrailModal || guardrailModal.phase === 'running') return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setGuardrailModal(null);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [guardrailModal]);

  // Forms
  const [showNewShopForm, setShowNewShopForm] = useState(false);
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

  const usdtBalanceNum = Number(altana?.balances?.usdt ?? 0);
  const cngnBalanceNum = Number(altana?.balances?.cngn ?? 0);
  const totalTreasuryUsd =
    altana?.balances
      ? usdtBalanceNum + (fxRate.usdtToCngn ? cngnBalanceNum / fxRate.usdtToCngn : 0)
      : null;
  const ngnEquivalent =
    altana?.balances && fxRate.usdtToCngn
      ? usdtBalanceNum * fxRate.usdtToCngn + cngnBalanceNum
      : null;

  useEffect(() => {
    if (!selectedReceipt) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedReceipt(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedReceipt]);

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
      setShowNewShopForm(false);
      setNotice({
        type: 'ok',
        text: `Shop registered: ${data.shop.name} on Celo Mainnet.`,
        txHash: data.shop?.registryTxHash ?? null,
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
        text: data.shop.paused ? `Paused ${shop.name}.` : `Resumed ${shop.name}.`,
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
        text: `Verified supplier locked: ${data.supplier.name}. Bill Portal ready.`,
        txHash: data.supplier?.registryTxHash ?? null,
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
        text: data.supplier.active ? `Re-activated ${sup.name}.` : `Revoked ${sup.name}.`,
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
    setGuardrailModal({
      phase: 'running',
      action: 'grant',
      detail: `Signing Altana EIP-7702 spending policy ($${weeklyUsdtCap}/wk USDT · ₦${Number(weeklyCngnCap).toLocaleString('en-NG')}/wk cNGN) on Celo Mainnet…`,
    });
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
      const grantTx = data.session?.grantTxHash ?? null;
      const expiryDate = data.session?.expiry
        ? new Date(data.session.expiry * 1000).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : `${durationDays} days`;
      setGuardrailModal({
        phase: 'done',
        action: 'grant',
        title: 'Spending session key granted',
        subtitle: 'Active on Celo Mainnet via Altana EIP-7702',
        txHash: grantTx,
        summaryRows: [
          { label: 'Weekly USDT cap', value: `$${Number(weeklyUsdtCap).toLocaleString('en-US')}` },
          { label: 'Weekly cNGN cap', value: `₦${Number(weeklyCngnCap).toLocaleString('en-NG')}` },
          { label: 'Expires', value: expiryDate },
          { label: 'Direct USDT.transfer()', value: 'Hard-blocked on-chain' },
        ],
      });
      setNotice({
        type: 'ok',
        text: `Granted Altana spending session key ($${weeklyUsdtCap}/wk cap).`,
        txHash: grantTx,
      });
      await loadAll();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Grant failed';
      setGuardrailModal({ phase: 'error', action: 'grant', text: errText });
      setNotice({ type: 'err', text: errText });
    } finally {
      setBusy(null);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setBusy(`revoke-${sessionId}`);
    setNotice(null);
    setGuardrailModal({
      phase: 'running',
      action: 'revoke',
      detail: 'Submitting 1-transaction kill switch to Altana EIP-7702 smart account on Celo Mainnet…',
    });
    try {
      const res = await fetch('/api/altana/session/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Revoke failed');
      const revokeTx = data.revokeTxHash ?? data.session?.revokeTxHash ?? null;
      setGuardrailModal({
        phase: 'done',
        action: 'revoke',
        title: 'Session key revoked on Celo',
        subtitle: 'Spending access terminated in 1 transaction',
        txHash: revokeTx,
        summaryRows: [
          { label: 'Session ID', value: `#${sessionId.replace(/^ses_/, '').slice(0, 8)}` },
          { label: 'Status', value: 'Permanently revoked' },
          { label: 'Local signer key', value: 'Deleted from server' },
        ],
      });
      setNotice({
        type: 'ok',
        text: 'Session key revoked in 1 transaction on Celo Mainnet.',
        txHash: revokeTx,
      });
      await loadAll();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Revoke failed';
      setGuardrailModal({ phase: 'error', action: 'revoke', text: errText });
      setNotice({ type: 'err', text: errText });
    } finally {
      setBusy(null);
    }
  }

  return (
    <WorkspaceShell
      activeNav={tab}
      merchant={merchant}
      fallbackWallet={altana?.walletAddress ?? null}
      onSelectDashboardTab={(next) => selectTab(next)}
    >
          {/* Floating Viewport Toast Notice (always visible, never shifts layout) */}
          {notice && (
            <div
              role="status"
              className={`fixed bottom-5 right-5 z-40 flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-[0_14px_38px_rgba(17,21,20,0.16)] backdrop-blur-md ${
                notice.type === 'ok'
                  ? 'border-[#cde6db] bg-white/95 text-[var(--ink)]'
                  : 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                {notice.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span className="leading-snug">{notice.text}</span>
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {notice.txHash && (
                  <a
                    href={`https://celoscan.io/tx/${notice.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#eef8f3] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--brand)] hover:bg-[#dff2e8]"
                  >
                    Receipt <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss"
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ==================== VIEW 1: DASHBOARD ==================== */}
          {tab === 'dashboard' && (
            <div className="space-y-5">
              {/* Quiet 1-line Dashboard Header (Matches all workspace tabs) */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                    Dashboard
                  </h1>
                  <p className="mt-0.5 text-[13.5px] text-[#6d7774]">
                    {activeShop ? activeShop.name : merchant.businessName} · Celo Mainnet
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void loadAll()}
                  title="Refresh Celo balances and FX rate"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e6eae8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#525c59] shadow-[0_1px_4px_rgba(17,21,20,0.03)] transition-colors hover:border-[#cfd6d3] hover:text-[var(--ink)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                  {fxRate.usdtToCngn ? (
                    <span className="tnum font-mono text-[11.5px] font-semibold text-[var(--ink)]">
                      $1 = ₦{fxRate.usdtToCngn.toFixed(0)}
                    </span>
                  ) : (
                    <span>Sync balances</span>
                  )}
                  <RefreshCw className={`h-3 w-3 text-[#8a9490] ${loading ? 'animate-spin text-[var(--ink)]' : ''}`} />
                </button>
              </div>

              {/* BLOCK 1: HERO TREASURY SUMMARY CARD */}
              <section className="rounded-[22px] border border-[#eaeceb] bg-white shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                <div className="p-6 sm:p-7">
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-xs font-medium text-[#6d7774]">Total treasury</p>
                      <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                        <p className="tnum font-display text-[44px] font-bold leading-none tracking-[-0.04em] text-[var(--ink)] sm:text-[48px]">
                          {totalTreasuryUsd !== null ? formatUsd(String(totalTreasuryUsd)) : '$0.00'}
                        </p>
                        {ngnEquivalent !== null && (
                          <span className="tnum font-mono text-xs font-semibold text-[#737e7a]">
                            ≈ {formatNgn(ngnEquivalent)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href="/till"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(17,21,20,0.12)] transition-colors hover:bg-[#232a27]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Charge customer
                      </Link>
                      <button
                        type="button"
                        onClick={() => selectTab('cashout')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e0e4e2] bg-white px-4 py-2.5 text-[13px] font-semibold text-[var(--ink)] transition-colors hover:border-[#c8d0cc] hover:bg-[#fafbfa]"
                      >
                        <Landmark className="h-3.5 w-3.5 text-[#525c59]" />
                        Bank
                      </button>
                    </div>
                  </div>

                  {/* Clean 3-column Treasury Breakdown Strip */}
                  <div className="mt-6 grid grid-cols-3 divide-x divide-[#e9ecea] rounded-2xl bg-[#f7f9f8] px-2 py-3">
                    <div className="px-3">
                      <p className="text-[11px] font-medium text-[#737e7a]">USDT balance</p>
                      <p className="tnum mt-0.5 truncate font-mono text-[13px] font-semibold text-[var(--ink)]">
                        {formatUsd(altana?.balances?.usdt)}
                      </p>
                    </div>
                    <div className="px-3">
                      <p className="text-[11px] font-medium text-[#737e7a]">cNGN (Naira)</p>
                      <p className="tnum mt-0.5 truncate font-mono text-[13px] font-semibold text-[var(--ink)]">
                        {formatNgn(altana?.balances?.cngn)}
                      </p>
                    </div>
                    <div className="px-3">
                      <p className="text-[11px] font-medium text-[#737e7a]">Celo</p>
                      <p className="tnum mt-0.5 truncate font-mono text-[13px] font-semibold text-[var(--ink)]">
                        {altana?.balances ? `${Number(altana.balances.celo).toFixed(2)} CELO` : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Clean Row 1: Altana Smart Treasury */}
                <div className="flex items-center justify-between border-t border-[#f0f2f1] px-6 py-3.5 text-[13.5px] sm:px-7">
                  <span className="text-[#525c59]">Altana smart treasury</span>
                  {altana?.walletAddress ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyValue('treasury', altana.walletAddress!)}
                        title="Copy treasury address"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[12.5px] font-semibold text-[var(--ink)] transition-colors hover:bg-[#f4f6f5]"
                      >
                        {shortAddr(altana.walletAddress)}
                        {copiedKey === 'treasury' ? (
                          <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#8a9490]" />
                        )}
                      </button>
                      <a
                        href={altana.explorerUrl ?? `https://celoscan.io/address/${altana.walletAddress}`}
                        target="_blank"
                        rel="noreferrer"
                        title="View on Celoscan"
                        aria-label="View on Celoscan"
                        className="grid h-7 w-7 place-items-center rounded-lg text-[#8a9490] transition-colors hover:bg-[#f4f6f5] hover:text-[var(--ink)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : (
                    <span className="font-mono text-xs font-medium text-[#737e7a]">Celo 42220</span>
                  )}
                </div>

                {/* Clean Row 2: AI Agent Guardrails */}
                <button
                  type="button"
                  onClick={() => selectTab('agent', 'guardrails')}
                  className="flex w-full cursor-pointer items-center justify-between border-t border-[#f0f2f1] px-6 py-3.5 text-left text-[13.5px] transition-colors hover:bg-[#fafbfa] sm:px-7"
                >
                  <span className="text-[#525c59]">AI agent spend guard</span>
                  <span className="inline-flex items-center gap-3">
                    <span className="tnum inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--brand)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                      {liveSessionCount > 0 ? `${liveSessionCount} active key` : '5-layer active'}
                    </span>
                    <span className="inline-flex items-center text-[13px] font-medium text-[#697370]">
                      Manage <ChevronRight className="ml-0.5 h-3.5 w-3.5 text-[#8a9490]" />
                    </span>
                  </span>
                </button>
              </section>

              {/* BLOCK 2: 4 TACTILE ACTION CARDS */}
              <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <Link
                  href="/till"
                  className="group rounded-[20px] border border-[#eaeceb] bg-white p-5 shadow-[0_2px_12px_rgba(17,21,20,0.025)] transition-all hover:-translate-y-0.5 hover:border-[#d5dcd8] hover:shadow-[0_8px_22px_rgba(17,21,20,0.055)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--ink)] group-hover:text-white">
                      <QrCode className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#b5bdb9] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                  </div>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">Checkout</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Ring up a sale</p>
                </Link>

                <button
                  type="button"
                  onClick={() => selectTab('cashout')}
                  className="group cursor-pointer rounded-[20px] border border-[#eaeceb] bg-white p-5 text-left shadow-[0_2px_12px_rgba(17,21,20,0.025)] transition-all hover:-translate-y-0.5 hover:border-[#d5dcd8] hover:shadow-[0_8px_22px_rgba(17,21,20,0.055)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--ink)] group-hover:text-white">
                      <Landmark className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#b5bdb9] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                  </div>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">Bank</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Naira in &amp; out</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('agent', 'chat')}
                  className="group cursor-pointer rounded-[20px] border border-[#eaeceb] bg-white p-5 text-left shadow-[0_2px_12px_rgba(17,21,20,0.025)] transition-all hover:-translate-y-0.5 hover:border-[#d5dcd8] hover:shadow-[0_8px_22px_rgba(17,21,20,0.055)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--ink)] group-hover:text-white">
                      <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#b5bdb9] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                  </div>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">AI agent</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">Chat, FX &amp; guardrails</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('shop')}
                  className="group cursor-pointer rounded-[20px] border border-[#eaeceb] bg-white p-5 text-left shadow-[0_2px_12px_rgba(17,21,20,0.025)] transition-all hover:-translate-y-0.5 hover:border-[#d5dcd8] hover:shadow-[0_8px_22px_rgba(17,21,20,0.055)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f3f5f4] text-[var(--ink)] transition-colors group-hover:bg-[var(--ink)] group-hover:text-white">
                      <Store className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#b5bdb9] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                  </div>
                  <p className="mt-4 text-[14px] font-semibold text-[var(--ink)]">My shop</p>
                  <p className="mt-0.5 text-[12px] text-[#737e7a]">
                    {shops.length === 0
                      ? 'Set up your shop'
                      : `${shops.length} ${shops.length === 1 ? 'shop' : 'shops'} · ${suppliers.length} ${suppliers.length === 1 ? 'supplier' : 'suppliers'}`}
                  </p>
                </button>
              </section>

              {/* BLOCK 3: CLEAN PAGINATED RECENT ACTIVITY LIST (FITS CLEANLY IN VIEWPORT) */}
              {(() => {
                const pageSize = 3;
                const totalPages = Math.max(1, Math.ceil(proofs.length / pageSize));
                const safePage = Math.min(activityPage, totalPages);
                const startIdx = (safePage - 1) * pageSize;
                const visibleProofs = proofs.slice(startIdx, startIdx + pageSize);

                return (
                  <section className="rounded-[22px] border border-[#eaeceb] bg-white p-5 sm:p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Recent activity</h2>
                      <Link
                        href="/proof"
                        className="inline-flex items-center text-[13px] font-medium text-[#697370] transition-colors hover:text-[var(--ink)]"
                      >
                        See all <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {proofs.length === 0 ? (
                      <div className="mt-4 rounded-2xl bg-[#f7f9f8] px-5 py-7 text-center">
                        <p className="text-[13.5px] font-medium text-[var(--ink)]">No activity yet</p>
                        <p className="mt-1 text-xs text-[#737e7a]">
                          Ring up a sale in Checkout or register your shop to see live Celo receipts here.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="mt-3 divide-y divide-[#f2f4f3]">
                          {visibleProofs.map((item) => {
                            const { Icon, tileClass } = getActivityMeta(item.kind);
                            const timeStr = formatActivityTime(item.createdAt);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedReceipt(item)}
                                className="group -mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-[#f7f9f8]"
                              >
                                <div className="flex min-w-0 items-center gap-3.5">
                                  <span
                                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tileClass}`}
                                  >
                                    <Icon className="h-4 w-4" strokeWidth={1.9} />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                                      {cleanActivityLabel(item.label)}
                                    </p>
                                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#737e7a]">
                                      {timeStr && <span>{timeStr}</span>}
                                      {timeStr && <span aria-hidden="true">·</span>}
                                      <span className="font-mono text-[11.5px]">{shortAddr(item.txHash)}</span>
                                    </p>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  {(() => {
                                    const amt = formatActivityAmount(item);
                                    if (!amt) {
                                      return (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f5ee] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]">
                                          <Check className="h-3 w-3" strokeWidth={2.6} />
                                          Verified
                                        </span>
                                      );
                                    }
                                    return (
                                      <span
                                        className={`tnum font-mono text-[13.5px] font-semibold ${
                                          amt.isOutgoing ? 'text-[var(--ink)]' : 'text-[var(--brand)]'
                                        }`}
                                      >
                                        {amt.text}
                                      </span>
                                    );
                                  })()}
                                  <ChevronRight className="h-4 w-4 text-[#c0c8c4] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {totalPages > 1 && (
                          <div className="mt-3 flex items-center justify-between border-t border-[#f0f2f1] pt-3 text-xs text-[#6d7774]">
                            <span className="tnum">
                              Showing {startIdx + 1}–{Math.min(startIdx + pageSize, proofs.length)} of{' '}
                              {proofs.length}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                                aria-label="Previous activity page"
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
                                onClick={() => setActivityPage((p) => Math.min(totalPages, p + 1))}
                                aria-label="Next activity page"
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
          )}

          {/* ==================== VIEW 2: BANK (DEPOSIT NAIRA, WITHDRAW, TEXTILE FX CONVERT) ==================== */}
          {tab === 'cashout' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                  Bank
                </h1>
                <p className="mt-1 text-[13.5px] text-[#6d7774]">
                  Deposit Naira, withdraw to any Nigerian bank, or convert USDT ↔ cNGN via Textile FX.
                </p>
              </div>
              <SwitchCashoutPanel
                destinationWallet={altana?.walletAddress ?? merchant.walletAddress ?? null}
                merchantName={activeShop?.name ?? merchant.businessName}
                availableUsdt={altana?.balances?.usdt ?? null}
                availableCngn={altana?.balances?.cngn ?? null}
                onSwapped={() => void loadAll()}
              />
            </div>
          )}

          {/* ==================== VIEW 3: AI AGENT (CONVERSATIONAL TREASURY + ALTANA GUARDRAILS) ==================== */}
          {tab === 'agent' && (
            <div className="space-y-5">
              {/* Clean Centered Pill Switch — Zero redundant page header above open canvas */}
              <div className="flex justify-center">
                <div
                  role="tablist"
                  aria-label="AI agent view"
                  className="inline-flex rounded-full bg-[#eaeeec] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={agentView === 'chat'}
                    onClick={() => selectAgentView('chat')}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-[13.5px] font-semibold transition-all ${
                      agentView === 'chat'
                        ? 'bg-white text-[var(--ink)] shadow-[0_1px_5px_rgba(17,21,20,0.08)]'
                        : 'text-[#626d69] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Sparkles className={`h-4 w-4 ${agentView === 'chat' ? 'text-[var(--brand)]' : ''}`} />
                    Chat
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={agentView === 'guardrails'}
                    onClick={() => selectAgentView('guardrails')}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-[13.5px] font-semibold transition-all ${
                      agentView === 'guardrails'
                        ? 'bg-white text-[var(--ink)] shadow-[0_1px_5px_rgba(17,21,20,0.08)]'
                        : 'text-[#626d69] hover:text-[var(--ink)]'
                    }`}
                  >
                    <ShieldCheck className={`h-4 w-4 ${agentView === 'guardrails' ? 'text-[var(--brand)]' : ''}`} />
                    Guardrails
                  </button>
                </div>
              </div>

              {agentView === 'chat' ? (
                <AgentChatPanel
                  shopId={activeShop?.id}
                  onExecuted={() => void loadAll()}
                  onOpenGuardrails={() => selectAgentView('guardrails')}
                />
              ) : (
                <>

              {/* Card 1: Spending Card & Permissions */}
              <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Spending permissions</h2>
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
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 transition-all focus-within:border-[var(--ink)] focus-within:ring-2 focus-within:ring-[var(--ink)]/8">
                          <span className="font-mono text-sm text-[#737e7a]">$</span>
                          <input
                            id="cap-usdt"
                            type="number"
                            step="0.5"
                            min="1"
                            value={weeklyUsdtCap}
                            onChange={(e) => setWeeklyUsdtCap(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 pl-1.5 font-mono text-sm text-[var(--ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="cap-cngn" className="block text-xs font-medium text-[#525c59]">
                          Weekly cNGN cap
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 transition-all focus-within:border-[var(--ink)] focus-within:ring-2 focus-within:ring-[var(--ink)]/8">
                          <span className="font-mono text-sm text-[#737e7a]">₦</span>
                          <input
                            id="cap-cngn"
                            type="number"
                            step="500"
                            min="500"
                            value={weeklyCngnCap}
                            onChange={(e) => setWeeklyCngnCap(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 pl-1.5 font-mono text-sm text-[var(--ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="cap-days" className="block text-xs font-medium text-[#525c59]">
                          Expires in
                        </label>
                        <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3 transition-all focus-within:border-[var(--ink)] focus-within:ring-2 focus-within:ring-[var(--ink)]/8">
                          <input
                            id="cap-days"
                            type="number"
                            min="1"
                            max="30"
                            value={durationDays}
                            onChange={(e) => setDurationDays(e.target.value)}
                            className="tnum w-full bg-transparent py-2.5 font-mono text-sm text-[var(--ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                          <span className="text-xs text-[#737e7a]">days</span>
                        </div>
                      </div>
                    </div>

                    {(altana?.sessions?.length ?? 0) === 0 &&
                      altana?.balances &&
                      Number(altana.balances.celo) < 20.5 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e7ebea] bg-[#f7f9f8] px-4 py-3 text-xs text-[#525c59]">
                          <p className="leading-relaxed">
                            First-time Altana activation needs{' '}
                            <strong className="font-semibold text-[var(--ink)]">~21 CELO (~$1.10)</strong>{' '}
                            in your treasury (currently{' '}
                            <span className="tnum font-mono font-semibold text-[var(--ink)]">
                              {Number(altana.balances.celo).toFixed(2)} CELO
                            </span>
                            ). Once activated, grants &amp; revokes cost fractions of a cent.
                          </p>
                          {altana.walletAddress && (
                            <button
                              type="button"
                              onClick={() => copyValue('altana-fund', altana.walletAddress!)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--ink)] shadow-2xs ring-1 ring-[#e0e4e2] hover:ring-[var(--ink)]"
                            >
                              {shortAddr(altana.walletAddress)}
                              {copiedKey === 'altana-fund' ? (
                                <Check className="h-3 w-3 text-[var(--brand)]" />
                              ) : (
                                <Copy className="h-3 w-3 text-[#737e7a]" />
                              )}
                            </button>
                          )}
                        </div>
                      )}

                    <button
                      type="submit"
                      disabled={busy === 'grant-session'}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-50"
                    >
                      <KeyRound className="h-4 w-4" />
                      {busy === 'grant-session' ? 'Granting session key…' : 'Grant spending session key'}
                    </button>
                  </form>
                ) : (
                  <div className="mt-5 border-t border-[#f0f2f1] pt-5">
                    <button
                      type="button"
                      onClick={() => selectTab('shop')}
                      className="cursor-pointer text-xs font-semibold text-[var(--brand)] hover:underline"
                    >
                      Create your shop in My shop first →
                    </button>
                  </div>
                )}
              </section>

              {/* Card 2: Session Keys */}
              <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">
                      Session keys ({activeSessions.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-[#737e7a]">
                      Scoped Altana EIP-7702 keys with 1-transaction instant revoke
                    </p>
                  </div>
                  {altana?.explorerUrl && (
                    <a
                      href={altana.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#e3e7e5] bg-[#f8faf9] px-3 py-1 font-mono text-[11px] font-medium text-[#525c59] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)]"
                    >
                      Altana Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {activeSessions.length === 0 ? (
                  <div className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-7 text-center">
                    <p className="text-[13.5px] font-medium text-[var(--ink)]">No session keys yet</p>
                    <p className="mt-1 text-xs text-[#737e7a]">
                      Grant a scoped key above to let your AI agent pay verified supplier bills within weekly caps.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {activeSessions.map((ses) => {
                      const isActive = ses.status === 'active';
                      const shortId = ses.id.replace(/^ses_/, '').slice(0, 8);
                      const expiryStr = new Date(ses.expiry * 1000).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      });

                      return (
                        <div
                          key={ses.id}
                          className={`rounded-2xl border p-4 transition-colors ${
                            isActive
                              ? 'border-[#cde6db] bg-[#fafdfb]'
                              : 'border-[#eaeceb] bg-[#fafbfa]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span
                                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                                  isActive
                                    ? 'bg-[#e7f5ee] text-[var(--brand)]'
                                    : 'bg-[#f1f3f2] text-[#737e7a]'
                                }`}
                              >
                                <KeyRound className="h-4 w-4" />
                              </span>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13.5px] font-semibold text-[var(--ink)]">
                                    Spending session key
                                  </span>
                                  <span className="rounded-md bg-[#eef1ef] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#626d69]">
                                    #{shortId}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                      isActive
                                        ? 'bg-[#e7f5ee] text-[var(--brand)]'
                                        : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    }`}
                                  >
                                    {isActive ? 'Active' : 'Revoked'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11.5px] text-[#737e7a]">
                                  Granted {formatActivityTime(ses.createdAt)}
                                  {ses.revokedAt ? ` · Revoked ${formatActivityTime(ses.revokedAt)}` : ''}
                                </p>
                              </div>
                            </div>

                            {isActive && (
                              <button
                                type="button"
                                disabled={busy === `revoke-${ses.id}`}
                                onClick={() => void handleRevokeSession(ses.id)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] transition-colors hover:bg-[#fbdcdc] disabled:opacity-60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {busy === `revoke-${ses.id}` ? 'Revoking…' : 'Revoke key'}
                              </button>
                            )}
                          </div>

                          {/* Clean 3-column limits strip */}
                          <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-white/80 p-3 ring-1 ring-[#eef1ef]">
                            <div>
                              <p className="text-[11px] text-[#737e7a]">USDT cap</p>
                              <p className="tnum mt-0.5 font-mono text-[12.5px] font-semibold text-[var(--ink)]">
                                ${Number(BigInt(ses.weeklyUsdtCapMinor)) / 1e6}/wk
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#737e7a]">cNGN cap</p>
                              <p className="tnum mt-0.5 font-mono text-[12.5px] font-semibold text-[var(--ink)]">
                                ₦{(Number(BigInt(ses.weeklyCngnCapMinor)) / 1e6).toLocaleString('en-NG')}/wk
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#737e7a]">Expires</p>
                              <p className="tnum mt-0.5 font-mono text-[12.5px] font-semibold text-[var(--ink)]">
                                {expiryStr}
                              </p>
                            </div>
                          </div>

                          {/* Both On-Chain Grant & Revoke Proof Links */}
                          {(ses.grantTxHash || ses.revokeTxHash) && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                              {ses.grantTxHash && (
                                <a
                                  href={`https://celoscan.io/tx/${ses.grantTxHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#cde6db] bg-[#eef8f3] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-[var(--brand)] transition-colors hover:bg-[#dff2e8]"
                                >
                                  Grant tx · {shortAddr(ses.grantTxHash)}{' '}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                              {ses.revokeTxHash && (
                                <a
                                  href={`https://celoscan.io/tx/${ses.revokeTxHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5d0cf] bg-[var(--danger-soft)] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-[var(--danger)] transition-colors hover:bg-[#fbdcdc]"
                                >
                                  Revoke tx · {shortAddr(ses.revokeTxHash)}{' '}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
                </>
              )}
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
              <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">Shops</h2>
                    <p className="mt-0.5 text-xs text-[#737e7a]">
                      {shops.length === 0
                        ? 'Register your shop to anchor your verified payout address.'
                        : `${shops.length} active on Celo Mainnet`}
                    </p>
                  </div>
                  {shops.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowNewShopForm((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#eff2f0] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[#e3e7e5]"
                    >
                      {showNewShopForm ? (
                        <>
                          <X className="h-3.5 w-3.5" /> Close
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" /> Add shop
                        </>
                      )}
                    </button>
                  )}
                </div>

                {shops.length > 0 && (
                  <div className="mt-4 space-y-2.5">
                    {shops.map((shop) => {
                      const selected = shop.id === activeShop?.id;
                      return (
                        <div
                          key={shop.id}
                          onClick={() => setSelectedShopId(shop.id)}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition-all ${
                            selected
                              ? 'border-[#d4dad7] bg-[#f7f9f8]'
                              : 'border-[#eff2f0] bg-[#fafbfa] hover:border-[#d5dcd8]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <span
                              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                                selected
                                  ? 'bg-[var(--ink)] text-white'
                                  : 'bg-[#edf1ef] text-[#525c59]'
                              }`}
                            >
                              <Store className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                                  {shop.name}
                                </p>
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    shop.paused ? 'bg-[#d9a23b]' : 'bg-[var(--brand)]'
                                  }`}
                                />
                              </div>
                              <p className="mt-0.5 font-mono text-xs text-[#6d7774]">
                                {shortAddr(shop.payoutAddress)} · Settle {shop.settlementCurrency}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy === `pause-${shop.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleShopPause(shop);
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#e2e7e4] bg-white px-3 py-1.5 text-xs font-medium text-[#525c59] transition-colors hover:border-[#cfd6d3] hover:text-[var(--ink)]"
                          >
                            {shop.paused ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5 text-[var(--brand)]" /> Resume
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5 text-[#737e7a]" /> Pause
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(shops.length === 0 || showNewShopForm) && (
                  <form
                    onSubmit={handleCreateShop}
                    className={`space-y-4 ${shops.length > 0 ? 'mt-5 border-t border-[#f0f2f1] pt-5' : 'mt-5'}`}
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
                          className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] transition-all outline-none focus:border-[var(--ink)] focus:ring-2 focus:ring-[var(--ink)]/8"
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
                          className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] transition-all outline-none focus:border-[var(--ink)] focus:ring-2 focus:ring-[var(--ink)]/8"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#525c59]">
                        Treasury currency
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 rounded-[14px] bg-[#eaeeec] p-1">
                        <button
                          type="button"
                          onClick={() => setSettlementCurrency('USDT')}
                          className={`cursor-pointer rounded-[10px] py-2 text-xs font-semibold transition-all ${
                            settlementCurrency === 'USDT'
                              ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                              : 'text-[#626d69] hover:text-[var(--ink)]'
                          }`}
                        >
                          Hold USDT (Dollar hedge)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettlementCurrency('CNGN')}
                          className={`cursor-pointer rounded-[10px] py-2 text-xs font-semibold transition-all ${
                            settlementCurrency === 'CNGN'
                              ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                              : 'text-[#626d69] hover:text-[var(--ink)]'
                          }`}
                        >
                          Hold cNGN (Celo Naira)
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy === 'create-shop'}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      {busy === 'create-shop' ? 'Registering on Celo…' : 'Register shop on-chain'}
                    </button>
                  </form>
                )}
              </section>

              {/* Card 2: Verified Suppliers */}
              <section className="rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15.5px] font-semibold text-[var(--ink)]">
                      Verified suppliers
                    </h2>
                    <p className="mt-0.5 text-xs text-[#737e7a]">
                      Locked on-chain so bills can never be rerouted by prompt injection.
                    </p>
                  </div>
                  {activeShop && (
                    <span className="rounded-full bg-[#eef8f3] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                      {activeShop.name}
                    </span>
                  )}
                </div>

                {activeShop ? (
                  <>
                    <form
                      onSubmit={handleAddSupplier}
                      className="mt-5 space-y-4 border-t border-[#f0f2f1] pt-5"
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
                            className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] transition-all outline-none focus:border-[var(--ink)] focus:ring-2 focus:ring-[var(--ink)]/8"
                          />
                        </div>

                        <div>
                          <label htmlFor="sup-cap" className="block text-xs font-medium text-[#525c59]">
                            Auto-pay limit (cNGN)
                          </label>
                          <div className="mt-1.5 flex items-center rounded-xl border border-[#e0e4e2] bg-white px-3.5 transition-all focus-within:border-[var(--ink)] focus-within:ring-2 focus-within:ring-[var(--ink)]/8">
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
                          className="mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] transition-all outline-none focus:border-[var(--ink)] focus:ring-2 focus:ring-[var(--ink)]/8"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy === 'add-supplier'}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-50"
                      >
                        <Lock className="h-4 w-4" />
                        {busy === 'add-supplier'
                          ? 'Locking supplier on-chain…'
                          : 'Lock supplier & generate bill link'}
                      </button>
                    </form>

                    {activeSuppliers.length === 0 ? (
                      <p className="mt-5 rounded-2xl bg-[#f7f9f8] px-5 py-6 text-center text-xs text-[#737e7a]">
                        No verified suppliers yet. Lock one above to open their private Bill Portal.
                      </p>
                    ) : (
                      <div className="mt-5 space-y-2.5 border-t border-[#f0f2f1] pt-5">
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
                                className="inline-flex items-center gap-1 rounded-xl bg-[var(--ink)] px-3.5 py-1.5 font-semibold text-white hover:bg-[#232a27]"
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
                                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#e0e4e2] bg-white px-3 py-1.5 font-medium text-[var(--ink)] hover:border-[var(--ink)]"
                              >
                                <Copy className="h-3.5 w-3.5 text-[#737e7a]" />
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
                  <p className="mt-4 rounded-2xl bg-[#f7f9f8] px-5 py-6 text-center text-xs text-[#737e7a]">
                    Register your shop above first to lock verified local suppliers.
                  </p>
                )}
              </section>
            </div>
          )}

          {/* IN-APP TRANSACTION RECEIPT MODAL */}
          {selectedReceipt &&
            (() => {
              const { Icon, tileClass, typeLabel } = getActivityMeta(selectedReceipt.kind);
              return (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Transaction receipt"
                  onClick={() => setSelectedReceipt(null)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-[430px] overflow-hidden rounded-[24px] border border-[#e7ebea] bg-white p-6 shadow-[0_24px_64px_rgba(17,21,20,0.18)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tileClass}`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={2} />
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(null)}
                        aria-label="Close receipt"
                        className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[#737e7a] transition-colors hover:bg-[#f4f6f5] hover:text-[var(--ink)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f5ee] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]">
                        <Check className="h-3 w-3" strokeWidth={2.6} />
                        Completed
                      </span>
                      {selectedReceipt.amountLabel && (
                        <p className="tnum mt-2.5 font-display text-[30px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                          {selectedReceipt.amountLabel}
                        </p>
                      )}
                      <h3 className="mt-2 text-[15px] font-semibold leading-snug text-[var(--ink)]">
                        {cleanActivityLabel(selectedReceipt.label)}
                      </h3>
                    </div>

                    <div className="mt-5 divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-4 text-xs">
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Type</span>
                        <span className="font-semibold text-[var(--ink)]">{typeLabel}</span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Date &amp; time</span>
                        <span className="font-medium text-[var(--ink)]">
                          {formatFullReceiptDate(selectedReceipt.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Network</span>
                        <span className="font-semibold text-[var(--ink)]">Celo Mainnet</span>
                      </div>
                      {selectedReceipt.recipient && (
                        <div className="flex items-center justify-between py-3">
                          <span className="text-[#6d7774]">Wallet</span>
                          <button
                            type="button"
                            onClick={() => copyValue('rcpt-wallet', selectedReceipt.recipient!)}
                            className="inline-flex cursor-pointer items-center gap-1.5 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
                          >
                            {shortAddr(selectedReceipt.recipient)}
                            {copiedKey === 'rcpt-wallet' ? (
                              <Check className="h-3 w-3 text-[var(--brand)]" />
                            ) : (
                              <Copy className="h-3 w-3 text-[#8a9490]" />
                            )}
                          </button>
                        </div>
                      )}
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Reference</span>
                        <button
                          type="button"
                          onClick={() => copyValue('rcpt-tx', selectedReceipt.txHash)}
                          className="inline-flex cursor-pointer items-center gap-1.5 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
                        >
                          {shortAddr(selectedReceipt.txHash)}
                          {copiedKey === 'rcpt-tx' ? (
                            <Check className="h-3 w-3 text-[var(--brand)]" />
                          ) : (
                            <Copy className="h-3 w-3 text-[#8a9490]" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 space-y-2">
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(null)}
                        className="flex w-full cursor-pointer items-center justify-center rounded-[14px] bg-[var(--ink)] py-3 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#232a27]"
                      >
                        Done
                      </button>
                      <a
                        href={`https://celoscan.io/tx/${selectedReceipt.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-[#697370] transition-colors hover:text-[var(--ink)]"
                      >
                        Verify on Celoscan <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ALTANA GUARDRAILS LIVE PROGRESS & RECEIPT MODAL */}
            {guardrailModal && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
                onClick={(e) => {
                  if (e.target === e.currentTarget && guardrailModal.phase !== 'running') {
                    setGuardrailModal(null);
                  }
                }}
              >
                <div className="w-full max-w-[440px] overflow-hidden rounded-[24px] border border-[#eaeceb] bg-white p-6 shadow-[0_24px_60px_rgba(17,21,20,0.22)]">
                  {guardrailModal.phase === 'running' && (
                    <div className="py-2">
                      <div className="flex items-center gap-3.5">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#e7f5ee] text-[var(--brand)]">
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </span>
                        <div>
                          <h3 className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                            {guardrailModal.action === 'grant'
                              ? 'Granting Altana session key…'
                              : 'Revoking session key on Celo…'}
                          </h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#6d7774]">
                            {guardrailModal.detail}
                          </p>
                        </div>
                      </div>
                      <div className="mt-5 rounded-2xl bg-[#f7f9f8] px-4 py-3 text-xs text-[#525c59]">
                        Confirming transaction through Altana EIP-7702 relay on Celo Mainnet. This takes ~5–10 seconds.
                      </div>
                    </div>
                  )}

                  {guardrailModal.phase === 'error' && (
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
                            <AlertTriangle className="h-5 w-5" />
                          </span>
                          <div>
                            <h3 className="font-display text-[17px] font-bold text-[var(--ink)]">
                              {guardrailModal.action === 'grant'
                                ? 'Could not grant session key'
                                : 'Could not revoke session key'}
                            </h3>
                            <p className="text-xs text-[#6d7774]">Please review the message below</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGuardrailModal(null)}
                          aria-label="Close"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#737e7a] hover:bg-[#f3f5f4] hover:text-[var(--ink)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-4 rounded-2xl bg-[var(--danger-soft)] p-3.5 text-xs leading-relaxed text-[var(--danger)]">
                        {guardrailModal.text}
                      </p>
                      <button
                        type="button"
                        onClick={() => setGuardrailModal(null)}
                        className="mt-5 w-full cursor-pointer rounded-xl bg-[var(--ink)] py-2.5 text-xs font-semibold text-white hover:bg-[#232a27]"
                      >
                        Close
                      </button>
                    </div>
                  )}

                  {guardrailModal.phase === 'done' && (
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                              guardrailModal.action === 'grant'
                                ? 'bg-[#e7f5ee] text-[var(--brand)]'
                                : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                            }`}
                          >
                            {guardrailModal.action === 'grant' ? (
                              <Check className="h-5 w-5" strokeWidth={2.6} />
                            ) : (
                              <ShieldCheck className="h-5 w-5" />
                            )}
                          </span>
                          <div>
                            <h3 className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                              {guardrailModal.title}
                            </h3>
                            <p className="text-xs text-[#6d7774]">{guardrailModal.subtitle}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGuardrailModal(null)}
                          aria-label="Close"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#737e7a] hover:bg-[#f3f5f4] hover:text-[var(--ink)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-4 divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-4 text-xs">
                        {guardrailModal.summaryRows.map((row) => (
                          <div key={row.label} className="flex items-center justify-between py-2.5">
                            <span className="text-[#6d7774]">{row.label}</span>
                            <span className="font-mono font-semibold text-[var(--ink)]">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-2">
                        {guardrailModal.txHash && (
                          <a
                            href={`https://celoscan.io/tx/${guardrailModal.txHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#232a27]"
                          >
                            View on Celoscan <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setGuardrailModal(null)}
                          className="cursor-pointer rounded-xl border border-[#e2e7e4] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
    </WorkspaceShell>
  );
}
