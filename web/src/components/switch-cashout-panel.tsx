'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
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

interface SwitchOfframp {
  reference: string;
  depositAddress: string;
  depositAmountUsdt: number | null;
  destinationNgn: number | null;
  rate: number | null;
  expiresAt: string | null;
}

const POPULAR_BANKS = ['GTBank', 'Access', 'OPay', 'Kuda', 'Zenith', 'UBA'];
const QUICK_AMOUNTS = ['5', '10', '25', '50'];

export function SwitchCashoutPanel() {
  const [configured, setConfigured] = useState<boolean>(true);
  const [asset, setAsset] = useState<string>('celo:usdt');
  const [rates, setRates] = useState<SwitchRates | null>(null);
  const [banks, setBanks] = useState<SwitchBank[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [bankFilter, setBankFilter] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState<string | null>(null);
  const [amountUsdt, setAmountUsdt] = useState('10');

  const [busy, setBusy] = useState<'lookup' | 'initiate' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offramp, setOfframp] = useState<SwitchOfframp | null>(null);
  const [copied, setCopied] = useState(false);

  const loadSwitch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/switch/cashout');
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      setAsset(data.asset ?? 'celo:usdt');
      setRates(data.rates ?? null);
      const list: SwitchBank[] = Array.isArray(data.banks) ? data.banks : [];
      setBanks(list);
      if (list.length > 0) {
        setBankCode((prev) => prev || list[0].code);
      }
      if (data.error) setError(data.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Switch Nigerian bank rates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSwitch();
  }, [loadSwitch]);

  const filteredBanks = useMemo(() => {
    const q = bankFilter.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    );
  }, [banks, bankFilter]);

  const selectedBank = useMemo(
    () => banks.find((b) => b.code === bankCode) ?? null,
    [banks, bankCode],
  );

  const numericAmount = Number(amountUsdt) > 0 ? Number(amountUsdt) : 0;
  const estimatedNgn =
    rates?.offrampNgnPerUsdt && numericAmount > 0
      ? numericAmount * rates.offrampNgnPerUsdt
      : null;

  function pickPopularBank(keyword: string) {
    setBankFilter(keyword);
    const match = banks.find((b) => b.name.toLowerCase().includes(keyword.toLowerCase()));
    if (match) {
      setBankCode(match.code);
      setAccountName(null);
    }
  }

  async function handleLookup() {
    setError(null);
    setAccountName(null);
    setOfframp(null);
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      setError('Select a Nigerian bank and enter a valid 10-digit NUBAN account number.');
      return;
    }
    setBusy('lookup');
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', bankCode, accountNumber }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Account lookup failed');
      if (!data.accountName) {
        throw new Error('Could not resolve bank account name. Double-check bank and NUBAN.');
      }
      setAccountName(data.accountName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setBusy(null);
    }
  }

  async function handleInitiate(e: FormEvent) {
    e.preventDefault();
    if (!accountName) {
      setError('Verify the Nigerian bank account name first.');
      return;
    }
    setBusy('initiate');
    setError(null);
    try {
      const res = await fetch('/api/switch/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'initiate',
          bankCode,
          accountNumber,
          accountName,
          amountUsdt: Number(amountUsdt),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not initiate bank cash-out');
      setOfframp(data.offramp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cash-out initiation failed');
    } finally {
      setBusy(null);
    }
  }

  function copyDeposit(addr: string) {
    void navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!configured) {
    return (
      <div className="rounded-[24px] border border-[var(--border)] bg-white p-8">
        <p className="rounded-2xl bg-[var(--warn-soft)] px-4 py-3 text-sm font-medium text-[var(--warn)]">
          Add <code className="font-mono">SWITCH_API_KEY</code> to <code className="font-mono">.env</code> to
          enable live Nigerian bank transfers and direct Naira cash-out.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* LEFT 7 COLS — Wise / Paystack-Style Transfer Builder */}
      <form
        onSubmit={handleInitiate}
        className="space-y-6 rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_6px_24px_rgba(17,21,20,0.03)] sm:p-8 xl:col-span-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
              Send USDT to a Nigerian Bank
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Instant settlement across {banks.length || 367} Nigerian banks via Switch ({asset}).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSwitch()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border)] bg-[#fafaf7] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--brand)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[var(--brand)] ${loading ? 'animate-spin' : ''}`} />
            Refresh rates
          </button>
        </div>

        {/* STEP 1 — AMOUNT & LIVE CONVERSION CARD */}
        <div className="rounded-2xl border border-[var(--border)] bg-[#fafaf7] p-5">
          <div className="flex items-center justify-between">
            <label htmlFor="cashout-amount" className="text-xs font-semibold text-[var(--muted)]">
              You withdraw
            </label>
            <div className="flex items-center gap-1.5">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountUsdt(preset)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    amountUsdt === preset
                      ? 'bg-[var(--brand)] text-white'
                      : 'border border-[var(--border)] bg-white text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--ink)]'
                  }`}
                >
                  ${preset}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/15">
            <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
              <span className="font-display text-2xl font-bold text-[var(--muted)]">$</span>
              <input
                id="cashout-amount"
                type="number"
                step="0.5"
                min="1"
                max="10000"
                value={amountUsdt}
                onChange={(e) => setAmountUsdt(e.target.value)}
                className="tnum w-full bg-transparent font-display text-3xl font-bold tracking-tight text-[var(--ink)] outline-none"
              />
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--brand-soft)] px-3 py-1.5 font-mono text-xs font-bold text-[var(--brand)]">
              <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
              USDT · Celo
            </span>
          </div>

          {/* Live Rate Connector */}
          <div className="my-3 flex items-center justify-between px-1 text-xs">
            <span className="inline-flex items-center gap-2 text-[var(--muted)]">
              <span className="grid h-6 w-6 place-items-center rounded-full border border-[var(--border)] bg-white text-[var(--brand)]">
                <ArrowDown className="h-3.5 w-3.5" />
              </span>
              {rates?.offrampNgnPerUsdt ? (
                <span className="tnum font-mono">
                  1 USDT = <strong className="text-[var(--ink)]">₦{rates.offrampNgnPerUsdt.toFixed(2)}</strong>
                </span>
              ) : (
                <span>Fetching live Switch rate…</span>
              )}
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--brand)]">
              Direct bank rail
            </span>
          </div>

          {/* Estimated Bank Payout */}
          <div className="flex items-center justify-between rounded-xl border border-[#cde6db] bg-[var(--mint-panel)]/70 px-4 py-3.5">
            <div>
              <p className="text-[11px] font-medium text-[var(--muted)]">Recipient bank receives</p>
              <p className="tnum mt-0.5 font-display text-2xl font-bold tracking-tight text-[var(--ink)]">
                {estimatedNgn
                  ? `₦${estimatedNgn.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : '₦0.00'}
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-bold text-[var(--ink)] shadow-2xs">
              NGN
            </span>
          </div>
        </div>

        {/* STEP 2 — RECIPIENT BANK DETAILS */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Recipient Bank Account
            </label>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_BANKS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => pickPopularBank(name)}
                  className="cursor-pointer rounded-full border border-[var(--border)] bg-[#fafaf7] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bank-search" className="block text-xs font-medium text-[var(--ink)]">
                Search Bank
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--muted)]" />
                <input
                  id="bank-search"
                  value={bankFilter}
                  onChange={(e) => setBankFilter(e.target.value)}
                  placeholder="Type GTBank, OPay, Kuda…"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-white py-2.5 pl-10 pr-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bank-select" className="block text-xs font-medium text-[var(--ink)]">
                Select Bank ({filteredBanks.length})
              </label>
              <select
                id="bank-select"
                value={bankCode}
                onChange={(e) => {
                  setBankCode(e.target.value);
                  setAccountName(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              >
                {filteredBanks.length === 0 ? (
                  <option value="">
                    {loading ? 'Loading 367 banks…' : 'No matching bank'}
                  </option>
                ) : (
                  filteredBanks.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="nuban-input" className="block text-xs font-medium text-[var(--ink)]">
              10-Digit NUBAN Account Number
            </label>
            <div className="mt-1.5 flex gap-2.5">
              <input
                id="nuban-input"
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setAccountName(null);
                }}
                placeholder="0123456789"
                className="tnum flex-1 rounded-xl border border-[var(--border-strong)] bg-white px-4 py-2.5 font-mono text-sm tracking-wider text-[var(--ink)] outline-none focus:border-[var(--brand)]"
              />
              <button
                type="button"
                disabled={busy === 'lookup' || accountNumber.length !== 10 || !bankCode}
                onClick={() => void handleLookup()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:bg-[var(--panel)] disabled:text-[var(--muted)]"
              >
                {busy === 'lookup' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking…
                  </>
                ) : (
                  'Verify Name'
                )}
              </button>
            </div>
          </div>

          {accountName && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#b7e2d1] bg-[var(--brand-soft)] px-4 py-3 text-xs font-medium text-[var(--brand-hover)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand)]" />
              <span>
                Verified Account Holder:{' '}
                <strong className="font-semibold text-[var(--ink)]">{accountName}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy === 'initiate' || !accountName || numericAmount <= 0}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:cursor-not-allowed disabled:bg-[var(--border-strong)] disabled:text-white/80"
          >
            {busy === 'initiate' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating Payout Quote…
              </>
            ) : (
              <>
                <ArrowDownToLine className="h-4 w-4" />
                {accountName ? 'Lock Rate & Generate Celo Deposit Address' : 'Verify Account Name Above to Continue'}
              </>
            )}
          </button>
        </div>
      </form>

      {/* RIGHT 5 COLS — Live Payout Summary Receipt / Deposit Slip */}
      <div className="flex flex-col justify-between rounded-[24px] border border-[var(--border)] bg-white p-6 shadow-[0_6px_24px_rgba(17,21,20,0.03)] sm:p-7 xl:col-span-5">
        {offramp ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Payout Quote Locked
              </span>
              <span className="font-mono text-xs text-[var(--muted)]">{offramp.reference}</span>
            </div>

            <div>
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                Send exact Celo USDT to complete
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Transfer from your Altana treasury or Celo wallet below. Switch settles Naira
                automatically to <strong className="text-[var(--ink)]">{accountName}</strong>.
              </p>
            </div>

            <div className="rounded-2xl border border-[#cde6db] bg-[var(--mint-panel)]/50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--muted)]">Single-Use Deposit Address</span>
                <button
                  type="button"
                  onClick={() => copyDeposit(offramp.depositAddress)}
                  className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--brand)] hover:underline"
                >
                  <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 break-all rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 font-mono text-xs text-[var(--ink)]">
                {offramp.depositAddress}
              </p>
            </div>

            <dl className="tnum space-y-2.5 border-t border-[var(--border)] pt-4 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--muted)]">Exact Amount to Send</dt>
                <dd className="font-mono font-bold text-[var(--ink)]">
                  {offramp.depositAmountUsdt ?? amountUsdt} USDT
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--muted)]">Bank Payout</dt>
                <dd className="font-display text-lg font-bold text-[var(--brand)]">
                  {offramp.destinationNgn
                    ? `₦${offramp.destinationNgn.toLocaleString('en-NG')}`
                    : estimatedNgn
                      ? `₦${estimatedNgn.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
                      : '—'}
                </dd>
              </div>
              {offramp.expiresAt && (
                <div className="flex items-center justify-between text-xs">
                  <dt className="inline-flex items-center gap-1 text-[var(--muted)]">
                    <Clock className="h-3.5 w-3.5" /> Quote valid until
                  </dt>
                  <dd className="font-mono text-[var(--ink)]">
                    {new Date(offramp.expiresAt).toLocaleTimeString()}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <div className="flex h-full flex-col justify-between space-y-6">
            <div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                  Live Transfer Summary
                </p>
                <Building2 className="h-4 w-4 text-[var(--brand)]" />
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-[var(--ink)]">
                Payout Preview
              </h3>

              <dl className="tnum mt-5 divide-y divide-[var(--border)] text-sm">
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[var(--muted)]">Source Rail</dt>
                  <dd className="font-mono text-xs font-semibold text-[var(--ink)]">
                    Celo Mainnet ({asset})
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[var(--muted)]">Recipient Bank</dt>
                  <dd className="max-w-[190px] truncate font-medium text-[var(--ink)]">
                    {selectedBank?.name ?? 'Select a bank'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[var(--muted)]">Account Holder</dt>
                  <dd className="max-w-[190px] truncate font-medium text-[var(--ink)]">
                    {accountName ?? (
                      <span className="text-xs text-[var(--muted)]">Pending NUBAN check</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[var(--muted)]">Live Switch Rate</dt>
                  <dd className="font-mono text-xs font-semibold text-[var(--brand)]">
                    {rates?.offrampNgnPerUsdt ? `₦${rates.offrampNgnPerUsdt.toFixed(2)} / USDT` : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[var(--muted)]">Estimated Payout</dt>
                  <dd className="font-display text-lg font-bold text-[var(--brand)]">
                    {estimatedNgn
                      ? `₦${estimatedNgn.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl bg-[#fafaf7] p-4 text-xs leading-relaxed text-[var(--muted)]">
              <p className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                <ShieldCheck className="h-4 w-4 text-[var(--brand)]" /> Live NUBAN Confirmation
              </p>
              <p className="mt-1">
                Every Nigerian bank account is verified against live bank records before generating
                a single-use Switch Celo deposit address.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
