'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Copy,
  RefreshCw,
  Search,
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
  const [amountUsdt, setAmountUsdt] = useState('5');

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
      if (list.length > 0 && !bankCode) {
        setBankCode(list[0].code);
      }
      if (data.error) setError(data.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Switch Nigerian bank rates');
    } finally {
      setLoading(false);
    }
  }, [bankCode]);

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

  const estimatedNgn =
    rates?.offrampNgnPerUsdt && Number(amountUsdt) > 0
      ? Number(amountUsdt) * rates.offrampNgnPerUsdt
      : null;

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

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Building2 className="h-5 w-5 text-[var(--accent)]" /> Direct Nigerian Bank Cash-Out
            (Switch)
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Convert Celo Mainnet <code className="text-white">{asset}</code> treasury directly into
            any Nigerian NUBAN bank account via Switch (<code className="text-white">api.onswitch.xyz</code>).
          </p>
        </div>

        <div className="flex items-center gap-3">
          {rates && (
            <div className="flex flex-wrap gap-2 font-mono text-xs">
              <span className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--muted)]">
                Bank-In:{' '}
                <strong className="text-white">
                  {rates.onrampNgnPerUsdt ? `₦${rates.onrampNgnPerUsdt.toFixed(2)}` : '—'}
                </strong>
              </span>
              <span className="rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-dim)] px-2.5 py-1 text-[var(--accent)]">
                Cash-Out:{' '}
                <strong>
                  {rates.offrampNgnPerUsdt ? `₦${rates.offrampNgnPerUsdt.toFixed(2)}/USD₮` : '—'}
                </strong>
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadSwitch()}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {!configured ? (
        <p className="mt-4 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-4 py-3 text-xs text-[var(--warn)]">
          Add <code>SWITCH_API_KEY</code> to <code>.env</code> to enable live Nigerian bank transfers
          and direct Naira cash-out.
        </p>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <form onSubmit={handleInitiate} className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--muted)]" />
              <input
                value={bankFilter}
                onChange={(e) => setBankFilter(e.target.value)}
                placeholder={`Filter ${banks.length || ''} Nigerian banks (e.g. GTBank, OPay, Access, Kuda)`}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-[var(--accent)]"
              />
            </div>

            <select
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
                setAccountName(null);
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--accent)]"
            >
              {filteredBanks.length === 0 ? (
                <option value="">
                  {loading ? 'Loading Nigerian banks…' : 'No matching bank'}
                </option>
              ) : (
                filteredBanks.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.name} ({bank.code})
                  </option>
                ))
              )}
            </select>

            <div className="flex gap-2">
              <input
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setAccountName(null);
                }}
                placeholder="10-digit NUBAN account number"
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                disabled={busy === 'lookup' || accountNumber.length !== 10 || !bankCode}
                onClick={() => void handleLookup()}
                className="cursor-pointer rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90 disabled:opacity-40"
              >
                {busy === 'lookup' ? 'Checking…' : 'Verify Name'}
              </button>
            </div>

            {accountName && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-3.5 py-2.5 text-xs text-[var(--accent)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Verified Beneficiary: <strong className="text-white">{accountName}</strong>
                </span>
              </div>
            )}

            <div className="flex items-center gap-3">
              <label className="flex-1 text-xs text-[var(--muted)]">
                Amount to Cash Out (USD₮)
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="10000"
                  value={amountUsdt}
                  onChange={(e) => setAmountUsdt(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-mono text-sm text-white outline-none focus:border-[var(--accent)]"
                />
              </label>
              <div className="pt-5 text-right text-xs">
                <span className="block text-[var(--muted)]">Est. Naira Payout</span>
                <span className="font-mono text-sm font-semibold text-[var(--accent)]">
                  {estimatedNgn
                    ? `₦${estimatedNgn.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
                    : '—'}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy === 'initiate' || !accountName}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-40"
            >
              <ArrowDownToLine className="h-4 w-4" />
              {busy === 'initiate'
                ? 'Creating Switch Bank Cash-Out…'
                : 'Generate Celo USD₮ Cash-Out Quote'}
            </button>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </form>

          <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 p-4">
            {offramp ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Live Switch Off-Ramp Ready
                  </span>
                  <span className="font-mono text-[var(--muted)]">{offramp.reference}</span>
                </div>
                <p className="text-[var(--muted)]">
                  Send exact Celo Mainnet <strong className="text-white">USD₮</strong> below; Switch
                  instantly credits <strong className="text-white">{accountName}</strong> in NGN.
                </p>

                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">Deposit Address (Celo)</span>
                    <button
                      type="button"
                      onClick={() => copyDeposit(offramp.depositAddress)}
                      className="flex cursor-pointer items-center gap-1 text-[var(--accent)] hover:underline"
                    >
                      <Copy className="h-3 w-3" /> {copied ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 break-all text-white">{offramp.depositAddress}</p>
                </div>

                <dl className="grid grid-cols-2 gap-2 font-mono">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <dt className="text-[var(--muted)]">Send Amount</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-white">
                      {offramp.depositAmountUsdt ?? amountUsdt} USD₮
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <dt className="text-[var(--muted)]">Bank Receives</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[var(--accent)]">
                      {offramp.destinationNgn
                        ? `₦${offramp.destinationNgn.toLocaleString('en-NG')}`
                        : estimatedNgn
                          ? `₦${estimatedNgn.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
                          : '—'}
                    </dd>
                  </div>
                </dl>

                {offramp.expiresAt && (
                  <p className="text-[11px] text-[var(--muted)]">
                    Quote expires: {new Date(offramp.expiresAt).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <div className="my-auto space-y-2 text-xs text-[var(--muted)]">
                <p className="font-semibold text-white">How Direct Bank Cash-Out Works</p>
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>Select your Nigerian bank and verify your 10-digit NUBAN holder name live.</li>
                  <li>
                    Enter how much <code className="text-white">USD₮</code> to convert from your
                    Altana treasury at the live NGN rate.
                  </li>
                  <li>
                    Switch generates a single-use Celo <code className="text-white">USD₮</code>{' '}
                    deposit address and settles Naira straight into your Nigerian bank account.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
