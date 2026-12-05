'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { encodeFunctionData, type Address, type Hex } from 'viem';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  appendAttributionTag,
  CELO_TOKENS,
  celoscanTxUrl,
  erc20Abi,
  formatMinorUnits,
} from '@/lib/celo';

interface OrderData {
  id: string;
  shopId: string;
  reference: string;
  description: string;
  amountNgnMinor: string;
  amountUsdtMinor: string;
  paymentMethod: string;
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed' | 'expired' | 'cancelled';
  payerAddress: string | null;
  txHash: string | null;
  switchReference: string | null;
  createdAt: string;
  paidAt: string | null;
}

interface ShopData {
  id: string;
  slug: string;
  name: string;
  payoutAddress: string;
  treasuryWallet: string;
  settlementCurrency: 'USDT' | 'CNGN';
  paused: boolean;
  registryTxHash: string | null;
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

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

type PaymentTab = 'bank' | 'wallet' | 'x402';

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function formatRemaining(
  expiresAt: string | null | undefined,
  nowMs: number,
  startedMs: number,
): { text: string; expired: boolean } {
  const target = expiresAt ? Date.parse(expiresAt) : startedMs + 30 * 60 * 1000;
  if (Number.isNaN(target)) return { text: '30:00 left', expired: false };
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (diffSec === 0) return { text: 'Expired', expired: true };
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return {
    text: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`,
    expired: false,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error(timeoutMessage)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(id);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(id);
        reject(err);
      },
    );
  });
}

function friendlyWalletError(err: unknown): string {
  const e = err as { code?: number; message?: string } | null;
  const code = e?.code;
  const msg = e?.message ?? '';
  if (code === 4001 || /user rejected|user denied|rejected the request/i.test(msg)) {
    return 'Wallet request cancelled.';
  }
  if (code === -32002 || /already pending/i.test(msg)) {
    return 'A wallet approval popup is already open — check your browser wallet extension.';
  }
  return msg || 'Wallet payment cancelled or failed.';
}

function formatOrderStatusLabel(status: OrderData['status'], monitoring: boolean): string {
  if (status === 'paid' || status === 'swept') return 'Paid';
  if (status === 'expired') return 'Expired';
  if (status === 'cancelled') return 'Cancelled';
  if (monitoring) return 'Monitoring transfer…';
  if (status === 'awaiting_deposit') return 'Awaiting transfer';
  if (status === 'failed') return 'Failed';
  return 'Awaiting payment';
}

export function CheckoutClient({
  orderId,
  initialOrder,
  initialShop,
  embedded = false,
}: {
  orderId: string;
  initialOrder: OrderData;
  initialShop: ShopData;
  embedded?: boolean;
}) {
  const [order, setOrder] = useState<OrderData>(initialOrder);
  const [shop] = useState<ShopData>(initialShop);
  const [tab, setTab] = useState<PaymentTab>('bank');
  const [selectedToken, setSelectedToken] = useState<'CNGN' | 'USDT'>('CNGN');

  const [walletBusy, setWalletBusy] = useState(false);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [manualTxHash, setManualTxHash] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const [bankBusy, setBankBusy] = useState(false);
  const [bankCancelling, setBankCancelling] = useState(false);
  const [bankMonitoring, setBankMonitoring] = useState(false);
  const [bankCancelledNotice, setBankCancelledNotice] = useState<string | null>(null);
  const [onramp, setOnramp] = useState<SwitchOnramp | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [onrampStartedMs, setOnrampStartedMs] = useState<number>(() => Date.now());

  const [x402Loading, setX402Loading] = useState(false);
  const [x402Challenge, setX402Challenge] = useState<unknown>(null);

  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const notifiedParentRef = useRef(false);
  const walletAttemptRef = useRef(0);
  const bankPollerRef = useRef<number | null>(null);
  const bankPollTokenRef = useRef(0);

  const attributionTag =
    process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG || 'celo_5fd48c169d70';
  const isPaid = order.status === 'paid' || order.status === 'swept';
  const isClosed = order.status === 'expired' || order.status === 'cancelled';

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const x402Url = `${origin}/api/x402/pay/${order.id}`;

  const stopBankMonitoring = useCallback(() => {
    if (bankPollerRef.current !== null) {
      window.clearTimeout(bankPollerRef.current);
      bankPollerRef.current = null;
    }
    bankPollTokenRef.current += 1;
    setBankMonitoring(false);
  }, []);

  useEffect(() => {
    return () => {
      stopBankMonitoring();
      walletAttemptRef.current += 1;
    };
  }, [stopBankMonitoring]);

  useEffect(() => {
    if (!onramp || isPaid) return;
    setOnrampStartedMs(Date.now());
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [onramp, isPaid]);

  const pollOrder = useCallback(async (): Promise<OrderData | null> => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.order) {
        setOrder(data.order);
        return data.order as OrderData;
      }
      return null;
    } catch {
      return null;
    }
  }, [orderId]);

  useEffect(() => {
    if (isPaid || isClosed) {
      stopBankMonitoring();
      if (isPaid && embedded && !notifiedParentRef.current && typeof window !== 'undefined') {
        notifiedParentRef.current = true;
        window.parent.postMessage({ type: 'TILLFX_CHECKOUT_PAID', order }, '*');
      }
      return;
    }
    const timer = window.setInterval(() => {
      void pollOrder();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaid, isClosed, embedded, order, pollOrder, stopBankMonitoring]);

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function confirmOnChainTx(txHash: string, token: 'CNGN' | 'USDT') {
    const res = await fetch(`/api/orders/${order.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ txHash, token }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error ?? 'Could not verify transaction on Celo Mainnet');
    }
    if (data.order) {
      setOrder(data.order);
    }
  }

  function handleCancelWalletConnect() {
    walletAttemptRef.current += 1;
    setWalletBusy(false);
    setWalletStatus(null);
    setError('Wallet connection cancelled.');
  }

  async function handleWalletPay() {
    setError(null);
    setWalletStatus(null);
    const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
    if (!eth) {
      setError(
        'No browser wallet found (MetaMask / MiniPay / Rabby). Pay with Bank NGN or paste a Celo tx hash below.',
      );
      return;
    }

    const attempt = walletAttemptRef.current + 1;
    walletAttemptRef.current = attempt;
    setWalletBusy(true);

    try {
      setWalletStatus('Connecting wallet…');
      const accounts = (await withTimeout(
        eth.request({ method: 'eth_requestAccounts' }),
        25_000,
        'Wallet connection timed out. Check your wallet extension and try again.',
      )) as string[];
      if (walletAttemptRef.current !== attempt) return;

      const from = accounts?.[0];
      if (!from) throw new Error('No wallet account authorized.');

      const currentChain = (await withTimeout(
        eth.request({ method: 'eth_chainId' }),
        15_000,
        'Could not read active network from your wallet.',
      )) as string;
      if (walletAttemptRef.current !== attempt) return;

      if (currentChain.toLowerCase() !== '0xa4ec') {
        setWalletStatus('Switching to Celo Mainnet…');
        try {
          await withTimeout(
            eth.request({
              method: 'wallet_switchEthereumChain',
              params: [{ chainId: '0xa4ec' }],
            }),
            25_000,
            'Network switch timed out in wallet.',
          );
        } catch (switchErr: unknown) {
          const code = (switchErr as { code?: number })?.code;
          if (code === 4902) {
            await withTimeout(
              eth.request({
                method: 'wallet_addEthereumChain',
                params: [
                  {
                    chainId: '0xa4ec',
                    chainName: 'Celo Mainnet',
                    nativeCurrency: { name: 'CELO', symbol: 'CELO', decimals: 18 },
                    rpcUrls: ['https://forno.celo.org'],
                    blockExplorerUrls: ['https://celoscan.io'],
                  },
                ],
              }),
              25_000,
              'Adding Celo Mainnet timed out in wallet.',
            );
          } else {
            throw switchErr;
          }
        }
      }
      if (walletAttemptRef.current !== attempt) return;

      const tokenCfg = selectedToken === 'USDT' ? CELO_TOKENS.USDT : CELO_TOKENS.CNGN;
      const symbolLabel = selectedToken === 'USDT' ? 'USDT' : 'cNGN';
      const amountMinor =
        selectedToken === 'USDT' ? BigInt(order.amountUsdtMinor) : BigInt(order.amountNgnMinor);

      const rawCalldata = encodeFunctionData({
        abi: erc20Abi,
        functionName: 'transfer',
        args: [shop.payoutAddress as Address, amountMinor],
      });
      const taggedCalldata: Hex = appendAttributionTag(rawCalldata, attributionTag);

      setWalletStatus(`Confirm ${formatMinorUnits(amountMinor)} ${symbolLabel} in wallet…`);
      const txHash = (await withTimeout(
        eth.request({
          method: 'eth_sendTransaction',
          params: [{ from, to: tokenCfg.address, data: taggedCalldata }],
        }),
        90_000,
        'Transaction confirmation timed out in wallet.',
      )) as string;
      if (walletAttemptRef.current !== attempt) return;

      setWalletStatus('Verifying payment on Celo…');
      await confirmOnChainTx(txHash, selectedToken);
      if (walletAttemptRef.current === attempt) {
        setWalletStatus(null);
      }
    } catch (err) {
      if (walletAttemptRef.current !== attempt) return;
      setError(friendlyWalletError(err));
      setWalletStatus(null);
    } finally {
      if (walletAttemptRef.current === attempt) {
        setWalletBusy(false);
      }
    }
  }

  async function handleManualConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setManualBusy(true);
    try {
      await confirmOnChainTx(manualTxHash.trim(), selectedToken);
      setManualTxHash('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setManualBusy(false);
    }
  }

  async function handleGenerateBankAccount() {
    stopBankMonitoring();
    setError(null);
    setBankCancelledNotice(null);
    setBankBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/switch-bank`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Could not create Nigerian virtual bank account');
      }
      setOnramp(data.onramp);
      void pollOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bank transfer generation failed');
    } finally {
      setBankBusy(false);
    }
  }

  function handleStartBankMonitoring() {
    if (!onramp) return;
    stopBankMonitoring();
    const token = bankPollTokenRef.current;
    setError(null);
    setBankMonitoring(true);

    let attempts = 0;
    const runCheck = async () => {
      if (bankPollTokenRef.current !== token) return;
      const latest = await pollOrder();
      if (bankPollTokenRef.current !== token) return;
      if (latest && (latest.status === 'paid' || latest.status === 'swept')) {
        stopBankMonitoring();
        return;
      }
      attempts += 1;
      if (attempts >= 180) {
        stopBankMonitoring();
        setError('Monitoring timed out after 15 minutes. Click "I\'ve sent the transfer" to check again.');
        return;
      }
      bankPollerRef.current = window.setTimeout(() => {
        void runCheck();
      }, 5000);
    };

    void runCheck();
  }

  async function handleCancelBankAccount() {
    stopBankMonitoring();
    setError(null);
    setBankCancelling(true);
    const closedAmount = onramp?.amountNgn ?? Math.ceil(Number(BigInt(order.amountNgnMinor)) / 1e6);
    try {
      const res = await fetch(`/api/orders/${order.id}/switch-bank`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.order) {
        setOrder(data.order);
      }
    } catch {
      // Still close locally so user is never trapped
    } finally {
      setOnramp(null);
      setBankCancelling(false);
      setBankCancelledNotice(
        `You closed the ₦${closedAmount.toLocaleString('en-NG')} bank transfer. Please do not send money to that account.`,
      );
    }
  }

  async function handleInspectX402() {
    if (x402Challenge !== null) {
      setX402Challenge(null);
      return;
    }
    setError(null);
    setX402Loading(true);
    try {
      const res = await fetch(`/api/x402/pay/${order.id}`, { cache: 'no-store' });
      const data = await res.json();
      setX402Challenge({
        httpStatus: res.status,
        paymentRequiredHeader: res.headers.get('payment-required') ? '(present)' : null,
        body: data,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch agent payment challenge');
    } finally {
      setX402Loading(false);
    }
  }

  const ngnDisplay = Number(BigInt(order.amountNgnMinor)) / 1e6;
  const usdtDisplay = Number(BigInt(order.amountUsdtMinor)) / 1e6;
  const bankCountdown = onramp ? formatRemaining(onramp.expiresAt, nowMs, onrampStartedMs) : null;
  const statusLabel = formatOrderStatusLabel(order.status, bankMonitoring);

  return (
    <div className={embedded ? 'p-4' : 'mx-auto max-w-[500px] px-4 py-8 sm:py-12'}>
      <div className="overflow-hidden rounded-[24px] border border-[#eaeceb] bg-white shadow-[0_8px_32px_rgba(17,21,20,0.06)]">
        {/* Clean Wise/Stripe Merchant Header */}
        <div className="border-b border-[#eff2f0] px-6 py-5 sm:px-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--brand)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verified merchant</span>
              </div>
              <h1 className="mt-1 truncate font-display text-[22px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                {shop.name}
              </h1>
              <button
                type="button"
                onClick={() => copyText('merchant-wallet', shop.payoutAddress)}
                className="mt-0.5 inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-[#6d7774] transition-colors hover:text-[var(--ink)]"
              >
                <span>{shortAddr(shop.payoutAddress)}</span>
                {copiedKey === 'merchant-wallet' ? (
                  <Check className="h-3 w-3 text-[var(--brand)]" />
                ) : (
                  <Copy className="h-3 w-3 text-[#9aa3a0]" />
                )}
              </button>
            </div>

            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                isPaid
                  ? 'bg-[#e7f5ee] text-[var(--brand)]'
                  : isClosed
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : bankMonitoring
                      ? 'bg-[#e7f5ee] text-[var(--brand)]'
                      : order.status === 'awaiting_deposit'
                        ? 'bg-[#fef6e4] text-[#9a6700]'
                        : 'bg-[#f2f4f3] text-[#525c59]'
              }`}
            >
              {isPaid ? (
                <Check className="h-3 w-3" strokeWidth={2.6} />
              ) : bankMonitoring ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
              )}
              {statusLabel}
            </span>
          </div>

          {/* Recessed Light Order Summary Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f7f9f8] px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                {order.description}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#737e7a]">Ref #{order.reference}</p>
            </div>
            <div className="tnum text-right">
              <p className="font-display text-[24px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)]">
                ₦{ngnDisplay.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
              </p>
              <p className="mt-1 font-mono text-[11.5px] font-medium text-[#6d7774]">
                ≈ ${usdtDisplay.toFixed(2)} USDT
              </p>
            </div>
          </div>
        </div>

        {/* Paid or Closed/Expired State */}
        {isClosed ? (
          <div className="space-y-5 p-6 sm:p-7">
            <div className="flex items-start gap-3.5 rounded-2xl bg-[#f7f9f8] p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[var(--ink)]">
                  {order.status === 'expired' ? 'Payment link expired' : 'Payment cancelled'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#525c59]">
                  {order.status === 'expired'
                    ? 'This checkout expired automatically after 30 minutes. Please do not send money to any previous account details for this order.'
                    : 'This checkout was cancelled. Please do not send money to any previous account details for this order.'}
                </p>
              </div>
            </div>

            {embedded ? (
              <button
                type="button"
                onClick={() => window.parent.postMessage({ type: 'TILLFX_CHECKOUT_CLOSE' }, '*')}
                className="flex w-full cursor-pointer items-center justify-center rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#232a27]"
              >
                Close checkout
              </button>
            ) : (
              <Link
                href="/till"
                className="flex w-full items-center justify-center rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#232a27]"
              >
                Create a new sale
              </Link>
            )}
          </div>
        ) : isPaid ? (
          <div className="space-y-5 p-6 sm:p-7">
            <div className="flex items-center gap-3.5 rounded-2xl bg-[#eef8f3] p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e0f2ea] text-[var(--brand)]">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[var(--ink)]">
                  Payment complete
                </h2>
                <p className="text-xs text-[#525c59]">
                  Settled to {shop.name} via {order.paymentMethod.replace('_', ' ')} on Celo.
                </p>
              </div>
            </div>

            <dl className="divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-4 text-xs">
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#6d7774]">Reference</dt>
                <dd className="font-mono font-semibold text-[var(--ink)]">#{order.reference}</dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#6d7774]">Amount</dt>
                <dd className="tnum font-semibold text-[var(--ink)]">
                  ₦{ngnDisplay.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
                </dd>
              </div>
              {order.payerAddress && (
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#6d7774]">Payer wallet</dt>
                  <dd className="font-mono text-[var(--ink)]">{shortAddr(order.payerAddress)}</dd>
                </div>
              )}
              {order.txHash && (
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#6d7774]">Transaction</dt>
                  <dd>
                    <button
                      type="button"
                      onClick={() => copyText('paid-tx', order.txHash!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
                    >
                      {shortAddr(order.txHash)}
                      {copiedKey === 'paid-tx' ? (
                        <Check className="h-3 w-3 text-[var(--brand)]" />
                      ) : (
                        <Copy className="h-3 w-3 text-[#8a9490]" />
                      )}
                    </button>
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-2">
              {embedded ? (
                <button
                  type="button"
                  onClick={() =>
                    window.parent.postMessage({ type: 'TILLFX_CHECKOUT_CLOSE' }, '*')
                  }
                  className="flex w-full cursor-pointer items-center justify-center rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#232a27]"
                >
                  Return to storefront
                </button>
              ) : (
                <Link
                  href="/proof"
                  className="flex w-full items-center justify-center rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#232a27]"
                >
                  Done
                </Link>
              )}
              {order.txHash && (
                <a
                  href={celoscanTxUrl(order.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-[#697370] transition-colors hover:text-[var(--ink)]"
                >
                  Verify on Celoscan <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-7">
            {/* Recessed 3-Tab Payment Rail Switcher */}
            <div
              role="tablist"
              aria-label="Payment method"
              className="grid grid-cols-3 rounded-[14px] bg-[#eaeeec] p-1 text-[12.5px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'bank'}
                onClick={() => {
                  setTab('bank');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] py-2.5 font-semibold transition-all ${
                  tab === 'bank'
                    ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                    : 'text-[#626d69] hover:text-[var(--ink)]'
                }`}
              >
                <Building2 className={`h-3.5 w-3.5 ${tab === 'bank' ? 'text-[var(--brand)]' : ''}`} />
                <span>Bank NGN</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'wallet'}
                onClick={() => {
                  setTab('wallet');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] py-2.5 font-semibold transition-all ${
                  tab === 'wallet'
                    ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                    : 'text-[#626d69] hover:text-[var(--ink)]'
                }`}
              >
                <Wallet className={`h-3.5 w-3.5 ${tab === 'wallet' ? 'text-[var(--brand)]' : ''}`} />
                <span>Celo Wallet</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'x402'}
                onClick={() => {
                  setTab('x402');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] py-2.5 font-semibold transition-all ${
                  tab === 'x402'
                    ? 'bg-white text-[var(--ink)] shadow-[0_1px_4px_rgba(17,21,20,0.08)]'
                    : 'text-[#626d69] hover:text-[var(--ink)]'
                }`}
              >
                <Bot className={`h-3.5 w-3.5 ${tab === 'x402' ? 'text-[var(--brand)]' : ''}`} />
                <span>AI x402</span>
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* TAB 1: Direct Nigerian Bank Transfer */}
            {tab === 'bank' && (
              <div className="mt-5 space-y-4">
                {onramp ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f5ee] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
                        {bankMonitoring ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Monitoring transfer…
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Transfer exact Naira below
                          </>
                        )}
                      </span>
                      {bankCountdown && (
                        <span
                          className={`tnum inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-[13.5px] font-bold tracking-tight ${
                            bankCountdown.expired
                              ? 'border-[#f5d0cf] bg-[var(--danger-soft)] text-[var(--danger)]'
                              : 'border-[#d8e0dd] bg-[#eef2f0] text-[var(--ink)]'
                          }`}
                        >
                          <Clock className="h-4 w-4 shrink-0" strokeWidth={2.3} />
                          {bankCountdown.text}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[#eef1ef] rounded-2xl bg-[#f7f9f8] px-4 text-xs">
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Bank</span>
                        <span className="font-semibold text-[var(--ink)]">
                          {onramp.bankName || 'Virtual Settlement Bank'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Account number</span>
                        <div className="flex items-center gap-2">
                          <span className="tnum font-mono text-sm font-bold tracking-wider text-[var(--ink)]">
                            {onramp.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('acct', onramp.accountNumber)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] shadow-2xs ring-1 ring-[#e2e7e4] hover:ring-[var(--ink)]"
                          >
                            {copiedKey === 'acct' ? (
                              <>
                                <Check className="h-3 w-3 text-[var(--brand)]" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3 text-[#737e7a]" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      {onramp.accountName && (
                        <div className="flex items-center justify-between py-3">
                          <span className="text-[#6d7774]">Account name</span>
                          <span className="font-medium text-[var(--ink)]">{onramp.accountName}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#6d7774]">Exact amount</span>
                        <span className="tnum font-display text-base font-bold text-[var(--ink)]">
                          ₦{onramp.amountNgn.toLocaleString('en-NG')}
                        </span>
                      </div>
                      {onramp.expectedUsdt && (
                        <div className="flex items-center justify-between py-3">
                          <span className="text-[#6d7774]">Merchant receives</span>
                          <span className="tnum font-mono font-semibold text-[var(--brand)]">
                            {onramp.expectedUsdt.toFixed(2)} USDT
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={bankMonitoring || bankCancelling || Boolean(bankCountdown?.expired)}
                        onClick={() => handleStartBankMonitoring()}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] py-3.5 text-[13.5px] font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-65"
                      >
                        {bankMonitoring ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" /> Monitoring transfer…
                          </>
                        ) : (
                          "I've sent the transfer"
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={bankCancelling}
                        onClick={() => void handleCancelBankAccount()}
                        className="cursor-pointer rounded-[14px] border border-[#e0e4e2] bg-white px-4 py-3.5 text-[13.5px] font-semibold text-[#525c59] transition-colors hover:border-[#cfd6d3] hover:text-[var(--ink)] disabled:opacity-50"
                      >
                        {bankCancelling ? 'Closing…' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="rounded-2xl bg-[#f7f9f8] p-4 text-xs leading-relaxed text-[#525c59]">
                      Pay in Naira from <strong className="text-[var(--ink)]">any Nigerian bank app</strong>{' '}
                      (GTBank, Access, OPay, Kuda, Zenith, Moniepoint). Funds settle automatically into{' '}
                      <strong className="text-[var(--ink)]">{shop.name}&apos;s</strong> Celo treasury.
                    </p>

                    {bankCancelledNotice && (
                      <p className="rounded-xl border border-[#ecefed] bg-[#fafbfa] px-3.5 py-2.5 text-xs text-[#525c59]">
                        {bankCancelledNotice}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={bankBusy}
                      onClick={() => void handleGenerateBankAccount()}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-50"
                    >
                      {bankBusy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Generating bank account…
                        </>
                      ) : (
                        <>
                          <Building2 className="h-4 w-4" /> Pay ₦
                          {Math.ceil(ngnDisplay).toLocaleString('en-NG')} via bank transfer
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: Celo Wallet (cNGN / USDT — ERC-8021 tagged automatically) */}
            {tab === 'wallet' && (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={walletBusy}
                    aria-pressed={selectedToken === 'CNGN'}
                    onClick={() => setSelectedToken('CNGN')}
                    className={`cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                      selectedToken === 'CNGN'
                        ? 'border-[var(--brand)]/60 bg-[#f4fbf8] shadow-[0_4px_14px_rgba(18,128,95,0.08)] ring-2 ring-[var(--brand)]/15'
                        : 'border-[#e8ecea] bg-[#fafbfa] hover:border-[#d2dad6] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--ink)]">Pay with cNGN</p>
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors ${
                          selectedToken === 'CNGN'
                            ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                            : 'border-[#cdd5d1] bg-white'
                        }`}
                      >
                        {selectedToken === 'CNGN' && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="tnum mt-2 font-mono text-[15px] font-bold text-[var(--ink)]">
                      {Number(formatMinorUnits(order.amountNgnMinor)).toLocaleString('en-NG', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      cNGN
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#737e7a]">Celo Native Naira</p>
                  </button>

                  <button
                    type="button"
                    disabled={walletBusy}
                    aria-pressed={selectedToken === 'USDT'}
                    onClick={() => setSelectedToken('USDT')}
                    className={`cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                      selectedToken === 'USDT'
                        ? 'border-[var(--brand)]/60 bg-[#f4fbf8] shadow-[0_4px_14px_rgba(18,128,95,0.08)] ring-2 ring-[var(--brand)]/15'
                        : 'border-[#e8ecea] bg-[#fafbfa] hover:border-[#d2dad6] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--ink)]">Pay with USDT</p>
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors ${
                          selectedToken === 'USDT'
                            ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                            : 'border-[#cdd5d1] bg-white'
                        }`}
                      >
                        {selectedToken === 'USDT' && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="tnum mt-2 font-mono text-[15px] font-bold text-[var(--ink)]">
                      {Number(formatMinorUnits(order.amountUsdtMinor)).toFixed(2)} USDT
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#737e7a]">Celo Tether USD</p>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={walletBusy}
                    onClick={() => void handleWalletPay()}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[var(--ink)] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(17,21,20,0.14)] transition-colors hover:bg-[#232a27] disabled:opacity-70"
                  >
                    {walletBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> {walletStatus || 'Processing…'}
                      </>
                    ) : (
                      <>
                        <Wallet className="h-4 w-4" /> Pay{' '}
                        {selectedToken === 'USDT'
                          ? `$${Number(formatMinorUnits(order.amountUsdtMinor)).toFixed(2)} USDT`
                          : `₦${Number(formatMinorUnits(order.amountNgnMinor)).toLocaleString('en-NG', { maximumFractionDigits: 2 })} cNGN`}
                      </>
                    )}
                  </button>
                  {walletBusy && (
                    <button
                      type="button"
                      onClick={handleCancelWalletConnect}
                      className="cursor-pointer rounded-[14px] border border-[#e0e4e2] bg-white px-4 py-3.5 text-sm font-semibold text-[#525c59] transition-colors hover:border-[#cfd6d3] hover:text-[var(--ink)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <form
                  onSubmit={handleManualConfirm}
                  className="space-y-2 border-t border-[#eff2f0] pt-4"
                >
                  <p className="text-[11.5px] text-[#6d7774]">
                    Paid from MiniPay or a mobile wallet? Paste your Celo transaction hash to verify:
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={manualTxHash}
                      onChange={(e) => setManualTxHash(e.target.value)}
                      placeholder="0x..."
                      className="flex-1 rounded-xl border border-[#e0e4e2] bg-white px-3 py-2 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                    />
                    <button
                      type="submit"
                      disabled={manualBusy || !manualTxHash.trim().startsWith('0x')}
                      className="cursor-pointer rounded-xl border border-[#e0e4e2] bg-[#f7f9f8] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-40"
                    >
                      {manualBusy ? 'Verifying…' : 'Verify Tx'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 3: Autonomous AI Agent Checkout (x402) */}
            {tab === 'x402' && (
              <div className="mt-5 space-y-3.5 text-xs">
                <p className="leading-relaxed text-[#525c59]">
                  Autonomous AI agents can pay this order automatically in gasless{' '}
                  <strong className="text-[var(--ink)]">USDT</strong> or{' '}
                  <strong className="text-[var(--ink)]">cNGN</strong>.
                </p>

                <div className="rounded-2xl border border-[#e7ebea] bg-[#f7f9f8] p-4 font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-[11px] font-semibold text-[#6d7774]">
                      Agent payment endpoint
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('x402url', x402Url)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--ink)] ring-1 ring-[#e2e7e4] transition-colors hover:ring-[var(--ink)]"
                    >
                      {copiedKey === 'x402url' ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--brand)]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-[#737e7a]" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 select-all break-all text-[11.5px] leading-relaxed text-[var(--ink)]">
                    {x402Url}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#232c28] bg-[#0e1311] p-4 font-mono text-[11.5px] text-white">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-[11px] font-medium text-white/65">
                      Run AI buyer agent
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('x402cmd', `pnpm x402:buy ${x402Url}`)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-sans text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/15"
                    >
                      {copiedKey === 'x402cmd' ? (
                        <>
                          <Check className="h-3 w-3 text-[#6ee7b7]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 select-all break-all leading-relaxed text-[#86efac]">
                    <span className="select-none text-white/40">$ </span>
                    pnpm x402:buy {x402Url}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={x402Loading}
                  onClick={() => void handleInspectX402()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-[#e0e4e2] bg-white px-4 py-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)] disabled:opacity-50"
                >
                  <Bot className="h-4 w-4 text-[var(--brand)]" />
                  {x402Loading
                    ? 'Loading live response…'
                    : x402Challenge !== null
                      ? 'Hide live response'
                      : 'Test live agent endpoint'}
                </button>

                {x402Challenge !== null && (
                  <div className="overflow-hidden rounded-2xl border border-[#e6eae8] bg-[#f7f9f8]">
                    <div className="flex items-center justify-between border-b border-[#e6eae8] px-3.5 py-2">
                      <span className="font-mono text-[10.5px] font-semibold text-[#6d7774]">
                        Live HTTP 402 response
                      </span>
                      <button
                        type="button"
                        onClick={() => setX402Challenge(null)}
                        className="cursor-pointer text-[11px] font-semibold text-[#525c59] hover:text-[var(--ink)]"
                      >
                        Close
                      </button>
                    </div>
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-all p-3.5 font-mono text-[10.5px] leading-relaxed text-[var(--ink)]">
                      {JSON.stringify(x402Challenge, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
