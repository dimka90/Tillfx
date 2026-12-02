'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';

interface SwitchBank {
  name: string;
  code: string;
}

interface SwitchRates {
  asset: string;
  onrampNgnPerUsdt: number | null;
  offrampNgnPerUsdt: number | null;
}

interface SwitchOnramp {
  reference: string;
  bankName: string | null;
  accountNumber: string;
  accountName: string | null;
  amountNgn: number;
  expectedUsdt: number | null;
  rate: number | null;
  expiresAt: string | null;
}

interface SwitchOfframp {
  reference: string;
  depositAddress: string;
  depositAmountUsdt: number | null;
  destinationNgn: number | null;
  rate: number | null;
  expiresAt: string | null;
}

const DEPOSIT_PRESETS = ['5000', '15000', '50000', '100000'];
const WITHDRAW_PRESETS = ['5', '10', '25', '50'];

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function SwitchCashoutPanel({
  destinationWallet = null,
  merchantName = 'TillFX Merchant',
  availableUsdt = null,
}: {
  destinationWallet?: string | null;
  merchantName?: string;
  availableUsdt?: string | null;
}) {
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [configured, setConfigured] = useState<boolean>(true);
  const [rates, setRates] = useState<SwitchRates | null>(null);
  const [banks, setBanks] = useState<SwitchBank[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Deposit state (Naira -> Celo USDT)
  const [depositNgn, setDepositNgn] = useState('15000');
  const [onramp, setOnramp] = useState<SwitchOnramp | null>(null);
  const [onrampStatus, setOnrampStatus] = useState<string | null>(null);

  // Withdraw state (Celo USDT -> Nigerian Bank)
  const [bankQuery, setBankQuery] = useState('');
  const [bankOpen, setBankOpen] = useState(false);
  const [selectedBank, setSelectedBank] = useState<SwitchBank | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState<string | null>(null);
  const [amountUsdt, setAmountUsdt] = useState('10');
  const [offramp, setOfframp] = useState<SwitchOfframp | null>(null);

  const [busy, setBusy] = useState<'deposit' | 'status' | 'lookup' | 'withdraw' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const lastLookupRef = useRef<string>('');

  const loadSwitch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/switch/cashout');
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      setRates(data.rates ?? null);
      const list: SwitchBank[] = Array.isArray(data.banks) ? data.banks : [];
      setBanks(list);
      if (data.error) setError(data.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Nigerian bank rates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSwitch();
  }, [loadSwitch]);

  useEffect(() => {
    if (!bankOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setBankOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setBankOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bankOpen]);

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    if (!q || (selectedBank && q === selectedBank.name.toLowerCase())) {
      return banks;
    }
    return banks.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    );
  }, [banks, bankQuery, selectedBank]);

  const lookupAccount = useCallback(async (bankCode: string, nuban: string) => {
    const key = `${bankCode}:${nuban}`;
    lastLookupRef.current = key;
    setError(null);
    setAccountName(null);
    setOfframp(null);
    setBusy('lookup');
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', bankCode, accountNumber: nuban }),
      });
      const data = await res.json();
      if (lastLookupRef.current !== key) return;
      if (!res.ok) throw new Error(data.error ?? 'Could not verify bank account');
      if (!data.accountName) {
        throw new Error('Could not resolve account name. Double-check bank and NUBAN.');
      }
      setAccountName(data.accountName);
    } catch (err) {
      if (lastLookupRef.current === key) {
        setError(err instanceof Error ? err.message : 'Account lookup failed');
      }
    } finally {
      if (lastLookupRef.current === key) {
        setBusy(null);
      }
    }
  }, []);

  useEffect(() => {
    if (mode !== 'withdraw') return;
    if (!selectedBank || accountNumber.length !== 10) return;
    const key = `${selectedBank.code}:${accountNumber}`;
    if (lastLookupRef.current === key) return;
    void lookupAccount(selectedBank.code, accountNumber);
  }, [mode, selectedBank, accountNumber, lookupAccount]);

  const depositNgnNum = Number(depositNgn) > 0 ? Number(depositNgn) : 0;
  const estimatedDepositUsdt =
    rates?.onrampNgnPerUsdt && depositNgnNum > 0
      ? depositNgnNum / rates.onrampNgnPerUsdt
      : null;

  const withdrawUsdtNum = Number(amountUsdt) > 0 ? Number(amountUsdt) : 0;
  const estimatedWithdrawNgn =
    rates?.offrampNgnPerUsdt && withdrawUsdtNum > 0
      ? withdrawUsdtNum * rates.offrampNgnPerUsdt
      : null;

  const availableUsdtNum =
    availableUsdt !== null && Number.isFinite(Number(availableUsdt)) ? Number(availableUsdt) : null;

  function copyValue(key: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function handleDepositSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setOnrampStatus(null);
    setBusy('deposit');
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deposit',
          amountNgn: Number(depositNgn),
          walletAddress: destinationWallet || undefined,
          holderName: merchantName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not create Naira deposit account');
      setOnramp(data.onramp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit initiation failed');
    } finally {
      setBusy(null);
    }
  }

  async function handleCheckDepositStatus() {
    if (!onramp) return;
    setBusy('status');
    setError(null);
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status', reference: onramp.reference }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Status check failed');
      setOnrampStatus(data.payment?.status ?? 'PENDING');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check status');
    } finally {
      setBusy(null);
    }
  }

  async function handleWithdrawSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedBank || !accountName) {
      setError('Select your Nigerian bank and enter a verified 10-digit account number.');
      return;
    }
    setBusy('withdraw');
    setError(null);
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'initiate',
          bankCode: selectedBank.code,
          accountNumber,
          accountName,
          amountUsdt: Number(amountUsdt),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not create withdrawal quote');
      setOfframp(data.offramp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal initiation failed');
    } finally {
      setBusy(null);
    }
  }

  if (!configured) {
    return (
      <div className="rounded-[22px] border border-[#ebebea] bg-white p-6">
        <p className="rounded-xl bg-[var(--warn-soft)] px-4 py-3 text-xs font-medium text-[var(--warn)]">
          Add <code className="font-mono">SWITCH_API_KEY</code> to <code className="font-mono">.env</code> to
          enable live Nigerian bank deposits and withdrawals.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* RECESSED SEGMENTED CONTROL */}
      <div className="flex items-center gap-2.5">
        <div
          role="tablist"
          aria-label="Bank transfer mode"
          className="grid flex-1 grid-cols-2 rounded-[14px] bg-[#eaeeec] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'deposit'}
            onClick={() => {
              setMode('deposit');
              setError(null);
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] py-2.5 text-[13.5px] font-semibold transition-all ${
              mode === 'deposit'
                ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                : 'text-[#626d69] hover:text-[var(--ink)]'
            }`}
          >
            <ArrowDownLeft className={`h-4 w-4 ${mode === 'deposit' ? 'text-[var(--brand)]' : ''}`} />
            Deposit Naira
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'withdraw'}
            onClick={() => {
              setMode('withdraw');
              setError(null);
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] py-2.5 text-[13.5px] font-semibold transition-all ${
              mode === 'withdraw'
                ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                : 'text-[#626d69] hover:text-[var(--ink)]'
            }`}
          >
            <ArrowUpRight className={`h-4 w-4 ${mode === 'withdraw' ? 'text-[var(--brand)]' : ''}`} />
            Withdraw to Bank
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadSwitch()}
          title="Refresh live rates"
          aria-label="Refresh live rates"
          className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[14px] bg-white text-[#525c59] shadow-[0_1px_4px_rgba(17,21,20,0.05)] ring-1 ring-[#eaeceb] transition-colors hover:text-[var(--brand)]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[var(--brand)]' : ''}`} />
        </button>
      </div>

      {/* ==================== MODE 1: DEPOSIT NAIRA ==================== */}
      {mode === 'deposit' && (
        <>
          {onramp ? (
            <section className="space-y-5 rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {onrampStatus ? `Status: ${onrampStatus}` : 'Virtual Naira account ready'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOnramp(null);
                    setOnrampStatus(null);
                  }}
                  className="cursor-pointer text-xs font-medium text-[#697370] hover:text-[var(--ink)]"
                >
                  New deposit
                </button>
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Transfer exact Naira from your bank app
                </h2>
                <p className="mt-1 text-xs text-[#6d7774]">
                  Pay from any Nigerian bank app. USDT settles straight into your Celo wallet.
                </p>
              </div>

              <div className="divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-5">
                <div className="flex items-center justify-between py-3.5 text-sm">
                  <span className="text-[#6d7774]">Bank</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {onramp.bankName ?? 'Switch Partner Bank'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-3.5 text-sm">
                  <span className="text-[#6d7774]">Account number</span>
                  <div className="flex items-center gap-2.5">
                    <span className="tnum font-mono text-base font-bold tracking-wider text-[var(--ink)]">
                      {onramp.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('dep-acct', onramp.accountNumber)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[var(--brand)] shadow-2xs ring-1 ring-[#e2e7e4] hover:bg-[#eef8f3]"
                    >
                      {copiedKey === 'dep-acct' ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {onramp.accountName && (
                  <div className="flex items-center justify-between py-3.5 text-sm">
                    <span className="text-[#6d7774]">Account name</span>
                    <span className="font-medium text-[var(--ink)]">{onramp.accountName}</span>
                  </div>
                )}

                <div className="flex items-center justify-between py-3.5 text-sm">
                  <span className="text-[#6d7774]">Exact amount</span>
                  <span className="tnum font-display text-lg font-bold text-[var(--ink)]">
                    ₦{onramp.amountNgn.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="flex items-center justify-between py-3.5 text-sm">
                  <span className="text-[#6d7774]">You receive</span>
                  <span className="tnum font-mono font-bold text-[var(--brand)]">
                    {onramp.expectedUsdt
                      ? `${onramp.expectedUsdt.toFixed(2)} USDT`
                      : estimatedDepositUsdt
                        ? `≈ ${estimatedDepositUsdt.toFixed(2)} USDT`
                        : '—'}
                  </span>
                </div>
              </div>

              {onramp.expiresAt && (
                <p className="flex items-center gap-1.5 text-xs text-[#737e7a]">
                  <Clock className="h-3.5 w-3.5" />
                  Expires at {new Date(onramp.expiresAt).toLocaleTimeString()} · Ref{' '}
                  <span className="font-mono">{onramp.reference.slice(0, 8)}</span>
                </p>
              )}

              {error && (
                <div className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy === 'status'}
                onClick={() => void handleCheckDepositStatus()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--brand)] py-3.5 text-[14.5px] font-semibold text-white shadow-[0_8px_22px_rgba(18,128,95,0.2)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                {busy === 'status' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Checking transfer…
                  </>
                ) : (
                  "I've sent the transfer — check status"
                )}
              </button>
            </section>
          ) : (
            <form
              onSubmit={handleDepositSubmit}
              className="space-y-5 rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7"
            >
              {/* UNIFIED TWO-HALF WISE-STYLE CONVERSION BOX */}
              <div className="overflow-hidden rounded-[18px] border border-[#e6eae8] bg-[#f8faf9]">
                {/* Top Half — You send NGN */}
                <div className="bg-white p-5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="deposit-ngn" className="font-medium text-[#697370]">
                      You send
                    </label>
                    <div className="flex items-center gap-1.5">
                      {DEPOSIT_PRESETS.map((preset) => {
                        const active = depositNgn === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setDepositNgn(preset)}
                            className={`tnum cursor-pointer rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-all ${
                              active
                                ? 'bg-[#eef8f3] text-[var(--brand-hover)] ring-1 ring-[var(--brand)]/40'
                                : 'bg-[#f4f6f5] text-[#626d69] hover:text-[var(--ink)]'
                            }`}
                          >
                            ₦{Number(preset) >= 1000 ? `${Number(preset) / 1000}k` : preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <span className="font-display text-3xl font-bold text-[#9aa3a0]">₦</span>
                      <input
                        id="deposit-ngn"
                        required
                        type="number"
                        min="1000"
                        step="500"
                        value={depositNgn}
                        onChange={(e) => setDepositNgn(e.target.value)}
                        className="tnum w-full bg-transparent font-display text-[36px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)] outline-none"
                      />
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#f4f6f5] px-3 py-1.5 font-mono text-xs font-bold text-[var(--ink)]">
                      NGN
                    </span>
                  </div>
                </div>

                {/* Seam Rate Connector */}
                <div className="relative flex items-center justify-between border-y border-[#edf1ef] bg-[#f7f9f8] px-5 py-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-2 text-[#697370]">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[var(--brand)] shadow-2xs ring-1 ring-[#e2e7e4]">
                      <ArrowDown className="h-3 w-3" />
                    </span>
                    {rates?.onrampNgnPerUsdt ? (
                      <span className="tnum font-mono">
                        1 USDT = <strong className="font-semibold text-[var(--ink)]">₦{rates.onrampNgnPerUsdt.toFixed(2)}</strong>
                      </span>
                    ) : (
                      <span>Live Switch rate</span>
                    )}
                  </span>
                  {destinationWallet && (
                    <span className="font-mono text-[11px] text-[#697370]">
                      To {shortAddr(destinationWallet)}
                    </span>
                  )}
                </div>

                {/* Bottom Half — You receive USDT */}
                <div className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="text-xs font-medium text-[#697370]">You receive on Celo</p>
                    <p className="tnum mt-1 font-display text-[30px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                      {estimatedDepositUsdt ? `$${estimatedDepositUsdt.toFixed(2)}` : '$0.00'}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1.5 font-mono text-xs font-bold text-[var(--brand)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                    USDT
                  </span>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy === 'deposit' || depositNgnNum < 1000}
                className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--brand)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_8px_22px_rgba(18,128,95,0.22)] transition-all hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:bg-[#cfd6d3] disabled:shadow-none"
              >
                {busy === 'deposit' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Generating bank details…
                  </>
                ) : (
                  <>
                    <span>Deposit ₦{depositNgnNum.toLocaleString('en-NG')} via bank transfer</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>
          )}
        </>
      )}

      {/* ==================== MODE 2: WITHDRAW TO BANK ==================== */}
      {mode === 'withdraw' && (
        <>
          {offramp ? (
            <section className="space-y-5 rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Withdrawal quote locked
                </span>
                <button
                  type="button"
                  onClick={() => setOfframp(null)}
                  className="cursor-pointer text-xs font-medium text-[#697370] hover:text-[var(--ink)]"
                >
                  New withdrawal
                </button>
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Send Celo USDT to complete payout
                </h2>
                <p className="mt-1 text-xs text-[#6d7774]">
                  Switch settles Naira straight to{' '}
                  <strong className="text-[var(--ink)]">{accountName}</strong> ({selectedBank?.name}).
                </p>
              </div>

              <div className="rounded-2xl bg-[#f7f9f8] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#525c59]">Celo USDT deposit address</span>
                  <button
                    type="button"
                    onClick={() => copyValue('offramp-addr', offramp.depositAddress)}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--brand)] hover:underline"
                  >
                    {copiedKey === 'offramp-addr' ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 break-all rounded-xl border border-[#e6eae8] bg-white px-3.5 py-2.5 font-mono text-xs text-[var(--ink)]">
                  {offramp.depositAddress}
                </p>
              </div>

              <div className="divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-5 text-sm">
                <div className="flex items-center justify-between py-3">
                  <span className="text-[#6d7774]">Send exact amount</span>
                  <span className="tnum font-mono font-bold text-[var(--ink)]">
                    {offramp.depositAmountUsdt ?? amountUsdt} USDT
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-[#6d7774]">Recipient gets</span>
                  <span className="tnum font-display text-lg font-bold text-[var(--brand)]">
                    {offramp.destinationNgn
                      ? `₦${offramp.destinationNgn.toLocaleString('en-NG')}`
                      : estimatedWithdrawNgn
                        ? `₦${estimatedWithdrawNgn.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
                        : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="text-[#6d7774]">Reference</span>
                  <span className="font-mono text-[var(--ink)]">{offramp.reference.slice(0, 8)}</span>
                </div>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleWithdrawSubmit}
              className="space-y-5 rounded-[22px] border border-[#eaeceb] bg-white p-6 shadow-[0_2px_16px_rgba(17,21,20,0.035)] sm:p-7"
            >
              {/* UNIFIED TWO-HALF WISE-STYLE CONVERSION BOX (NO REPETITIVE STACKED BOXES) */}
              <div className="overflow-hidden rounded-[18px] border border-[#e6eae8] bg-[#f8faf9]">
                {/* Top Half — You withdraw USDT */}
                <div className="bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label htmlFor="withdraw-usdt" className="font-medium text-[#697370]">
                      You send
                      {availableUsdtNum !== null && (
                        <span className="ml-2 font-mono text-[11px] text-[#8a9490]">
                          · Balance ${availableUsdtNum.toFixed(2)}
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-1.5">
                      {WITHDRAW_PRESETS.map((preset) => {
                        const active = amountUsdt === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmountUsdt(preset)}
                            className={`tnum cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-all ${
                              active
                                ? 'bg-[#eef8f3] text-[var(--brand-hover)] ring-1 ring-[var(--brand)]/40'
                                : 'bg-[#f4f6f5] text-[#626d69] hover:text-[var(--ink)]'
                            }`}
                          >
                            ${preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <span className="font-display text-3xl font-bold text-[#9aa3a0]">$</span>
                      <input
                        id="withdraw-usdt"
                        required
                        type="number"
                        step="0.5"
                        min="1"
                        max="10000"
                        value={amountUsdt}
                        onChange={(e) => setAmountUsdt(e.target.value)}
                        className="tnum w-full bg-transparent font-display text-[36px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)] outline-none"
                      />
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1.5 font-mono text-xs font-bold text-[var(--brand)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                      USDT
                    </span>
                  </div>
                </div>

                {/* Seam Rate Connector */}
                <div className="flex items-center justify-between border-y border-[#edf1ef] bg-[#f7f9f8] px-5 py-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-2 text-[#697370]">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[var(--brand)] shadow-2xs ring-1 ring-[#e2e7e4]">
                      <ArrowDown className="h-3 w-3" />
                    </span>
                    {rates?.offrampNgnPerUsdt ? (
                      <span className="tnum font-mono">
                        1 USDT = <strong className="font-semibold text-[var(--ink)]">₦{rates.offrampNgnPerUsdt.toFixed(2)}</strong>
                      </span>
                    ) : (
                      <span>Live Switch rate</span>
                    )}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--brand)]">Instant bank rail</span>
                </div>

                {/* Bottom Half — Recipient gets NGN */}
                <div className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="text-xs font-medium text-[#697370]">Recipient receives</p>
                    <p className="tnum mt-1 font-display text-[30px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                      {estimatedWithdrawNgn
                        ? `₦${estimatedWithdrawNgn.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '₦0.00'}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1.5 font-mono text-xs font-bold text-[var(--ink)] ring-1 ring-[#e6eae8]">
                    NGN
                  </span>
                </div>
              </div>

              {/* SIDE-BY-SIDE BANK COMBOBOX + 10-DIGIT ACCOUNT NUMBER */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div ref={comboboxRef} className="relative">
                  <label htmlFor="bank-combobox" className="block text-xs font-medium text-[#525c59]">
                    Bank
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 transition-all focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/10">
                    <Building2 className="h-4 w-4 shrink-0 text-[#8a9490]" />
                    <input
                      id="bank-combobox"
                      type="text"
                      role="combobox"
                      aria-expanded={bankOpen}
                      aria-autocomplete="list"
                      value={bankQuery}
                      onFocus={() => setBankOpen(true)}
                      onChange={(e) => {
                        setBankQuery(e.target.value);
                        setBankOpen(true);
                        if (selectedBank && e.target.value !== selectedBank.name) {
                          setSelectedBank(null);
                          setAccountName(null);
                          lastLookupRef.current = '';
                        }
                      }}
                      placeholder={loading ? 'Loading banks…' : 'Search bank (OPay, GTBank…)'}
                      className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] placeholder:text-[#9aa3a0] outline-none"
                    />
                    {bankQuery && (
                      <button
                        type="button"
                        aria-label="Clear bank"
                        onClick={() => {
                          setBankQuery('');
                          setSelectedBank(null);
                          setAccountName(null);
                          lastLookupRef.current = '';
                          setBankOpen(true);
                        }}
                        className="cursor-pointer rounded-md p-0.5 text-[#8a9490] hover:bg-[#f3f5f4] hover:text-[var(--ink)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Toggle bank list"
                      onClick={() => setBankOpen((v) => !v)}
                      className="cursor-pointer p-0.5 text-[#8a9490] hover:text-[var(--ink)]"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${bankOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {bankOpen && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-[#e2e7e4] bg-white p-1.5 shadow-[0_14px_38px_rgba(17,21,20,0.12)]">
                      {filteredBanks.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-[#737e7a]">
                          {loading ? 'Loading 367 banks…' : 'No matching bank'}
                        </p>
                      ) : (
                        filteredBanks.map((bank) => {
                          const isSelected = selectedBank?.code === bank.code;
                          return (
                            <button
                              key={bank.code}
                              type="button"
                              onClick={() => {
                                setSelectedBank(bank);
                                setBankQuery(bank.name);
                                setBankOpen(false);
                                setAccountName(null);
                                lastLookupRef.current = '';
                              }}
                              className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13.5px] transition-colors ${
                                isSelected
                                  ? 'bg-[#eef8f3] font-semibold text-[var(--brand-hover)]'
                                  : 'text-[var(--ink)] hover:bg-[#f6f7f6]'
                              }`}
                            >
                              <span className="truncate">{bank.name}</span>
                              {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--brand)]" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="nuban-input" className="text-xs font-medium text-[#525c59]">
                      Account number
                    </label>
                    {busy === 'lookup' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand)]">
                        <Loader2 className="h-3 w-3 animate-spin" /> Checking…
                      </span>
                    )}
                  </div>
                  <input
                    id="nuban-input"
                    value={accountNumber}
                    onChange={(e) => {
                      const next = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setAccountNumber(next);
                      if (next.length < 10) {
                        setAccountName(null);
                        lastLookupRef.current = '';
                      }
                    }}
                    placeholder="10-digit NUBAN"
                    className="tnum mt-1.5 w-full rounded-xl border border-[#e0e4e2] bg-white px-3.5 py-2.5 font-mono text-sm tracking-wider text-[var(--ink)] transition-all outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand)]/10"
                  />
                </div>
              </div>

              {/* POLISHED BENEFICIARY CONFIRMATION CARD (AVATAR + NAME + BANK + VERIFIED PILL) */}
              {accountName && selectedBank && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#dcece4] bg-[#f4fbf7] px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--brand)] font-display text-xs font-bold text-white">
                      {initialsFromName(accountName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                        {accountName}
                      </p>
                      <p className="tnum truncate text-xs text-[#626d69]">
                        {selectedBank.name} · {accountNumber}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)] ring-1 ring-[#d3eadf]">
                    <Check className="h-3 w-3" strokeWidth={2.8} /> Verified
                  </span>
                </div>
              )}

              {error && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {error}
                  </span>
                  {selectedBank && accountNumber.length === 10 && !accountName && (
                    <button
                      type="button"
                      onClick={() => void lookupAccount(selectedBank.code, accountNumber)}
                      className="shrink-0 cursor-pointer font-semibold underline"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy === 'withdraw' || !selectedBank || !accountName || withdrawUsdtNum <= 0}
                className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--brand)] px-5 py-3.5 text-[14.5px] font-semibold text-white shadow-[0_8px_22px_rgba(18,128,95,0.22)] transition-all hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:bg-[#cfd6d3] disabled:shadow-none"
              >
                {busy === 'withdraw' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating withdrawal quote…
                  </>
                ) : accountName && selectedBank ? (
                  <>
                    <span>
                      Withdraw ${withdrawUsdtNum}
                      {estimatedWithdrawNgn
                        ? ` · ₦${estimatedWithdrawNgn.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
                        : ''}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                ) : (
                  'Select bank & enter 10-digit account'
                )}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
