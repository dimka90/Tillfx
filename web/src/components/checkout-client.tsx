'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { encodeFunctionData, type Address, type Hex } from 'viem';
import {
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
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
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed';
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

type PaymentTab = 'wallet' | 'bank' | 'x402';

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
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
  const [tab, setTab] = useState<PaymentTab>('wallet');
  const [selectedToken, setSelectedToken] = useState<'CNGN' | 'USDT'>('CNGN');

  const [walletBusy, setWalletBusy] = useState(false);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [manualTxHash, setManualTxHash] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const [bankBusy, setBankBusy] = useState(false);
  const [onramp, setOnramp] = useState<SwitchOnramp | null>(null);

  const [x402Loading, setX402Loading] = useState(false);
  const [x402Challenge, setX402Challenge] = useState<unknown>(null);

  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const notifiedParentRef = useRef(false);

  const attributionTag =
    process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG || 'celo_5fd48c169d70';
  const isPaid = order.status === 'paid' || order.status === 'swept';

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const x402Url = `${origin}/api/x402/pay/${order.id}`;

  const pollOrder = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.order) {
        setOrder(data.order);
      }
    } catch {
      // ignore transient network glitches during polling
    }
  }, [orderId]);

  useEffect(() => {
    if (isPaid) {
      if (embedded && !notifiedParentRef.current && typeof window !== 'undefined') {
        notifiedParentRef.current = true;
        window.parent.postMessage({ type: 'TILLFX_CHECKOUT_PAID', order }, '*');
      }
      return;
    }
    const timer = setInterval(() => {
      void pollOrder();
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaid, embedded, order, pollOrder]);

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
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

  async function handleWalletPay() {
    setError(null);
    setWalletStatus(null);
    const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
    if (!eth) {
      setError(
        'No injected Celo browser wallet found (MetaMask / MiniPay / Rabby). You can still pay via Nigerian Bank Transfer or paste a Celo tx hash below.',
      );
      return;
    }

    setWalletBusy(true);
    try {
      setWalletStatus('Connecting wallet…');
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const from = accounts[0];
      if (!from) throw new Error('No wallet account authorized.');

      // Ensure Celo Mainnet (42220 = 0xa4ec)
      const currentChain = (await eth.request({ method: 'eth_chainId' })) as string;
      if (currentChain.toLowerCase() !== '0xa4ec') {
        setWalletStatus('Switching to Celo Mainnet (42220)…');
        try {
          await eth.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: '0xa4ec' }],
          });
        } catch (switchErr: unknown) {
          const code = (switchErr as { code?: number })?.code;
          if (code === 4902) {
            await eth.request({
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
            });
          } else {
            throw switchErr;
          }
        }
      }

      const tokenCfg = selectedToken === 'USDT' ? CELO_TOKENS.USDT : CELO_TOKENS.CNGN;
      const amountMinor =
        selectedToken === 'USDT' ? BigInt(order.amountUsdtMinor) : BigInt(order.amountNgnMinor);

      const rawCalldata = encodeFunctionData({
        abi: erc20Abi,
        functionName: 'transfer',
        args: [shop.payoutAddress as Address, amountMinor],
      });
      const taggedCalldata: Hex = appendAttributionTag(rawCalldata, attributionTag);

      setWalletStatus(
        `Approve ${formatMinorUnits(amountMinor)} ${tokenCfg.displaySymbol} transfer (ERC-8021 tagged)…`,
      );
      const txHash = (await eth.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from,
            to: tokenCfg.address,
            data: taggedCalldata,
          },
        ],
      })) as string;

      setWalletStatus('Confirming transaction on Celo Mainnet…');
      await confirmOnChainTx(txHash, selectedToken);
      setWalletStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet payment cancelled or failed');
      setWalletStatus(null);
    } finally {
      setWalletBusy(false);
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
    setError(null);
    setBankBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/switch-bank`, {
        method: 'POST',
      });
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

  async function handleInspectX402() {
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
      setError(err instanceof Error ? err.message : 'Could not fetch x402 challenge');
    } finally {
      setX402Loading(false);
    }
  }

  const ngnDisplay = Number(BigInt(order.amountNgnMinor)) / 1e6;
  const usdtDisplay = Number(BigInt(order.amountUsdtMinor)) / 1e6;

  return (
    <div className={embedded ? 'p-4' : 'mx-auto max-w-xl px-4 py-8'}>
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl">
        {/* Confirmation of Payee Header */}
        <div className="border-b border-[var(--border)] bg-[var(--bg)]/80 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                <ShieldCheck className="h-3.5 w-3.5" /> Confirmation of Payee
              </p>
              <h1 className="mt-1 text-xl font-bold text-white">{shop.name}</h1>
              <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                Locked Celo Wallet: <span className="text-white">{shortAddr(shop.payoutAddress)}</span>
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                isPaid
                  ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                  : order.status === 'awaiting_deposit'
                    ? 'bg-[var(--warn)]/15 text-[var(--warn)]'
                    : 'bg-white/10 text-white/80'
              }`}
            >
              {order.status.replace('_', ' ')}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div>
              <p className="text-xs text-[var(--muted)]">{order.description}</p>
              <p className="font-mono text-[11px] text-[var(--muted)]">Ref #{order.reference}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xl font-bold text-white">
                ₦{ngnDisplay.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
              </p>
              <p className="font-mono text-xs text-[var(--accent)]">
                ≈ {usdtDisplay.toFixed(4)} USD₮ (Textile FX)
              </p>
            </div>
          </div>
        </div>

        {/* Paid Receipt State */}
        {isPaid ? (
          <div className="space-y-4 p-6">
            <div className="flex items-center gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] p-4">
              <CheckCircle2 className="h-7 w-7 shrink-0 text-[var(--accent)]" />
              <div>
                <h2 className="font-semibold text-white">Payment Verified on Celo Mainnet</h2>
                <p className="text-xs text-[var(--accent)]">
                  Settled to {shop.name} via {order.paymentMethod.replace('_', ' ')} · ERC-8021
                  tagged
                </p>
              </div>
            </div>

            <dl className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-4 font-mono text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted)]">Order Reference</dt>
                <dd className="text-white">{order.reference}</dd>
              </div>
              {order.payerAddress && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">Payer Wallet</dt>
                  <dd className="text-white">{shortAddr(order.payerAddress)}</dd>
                </div>
              )}
              {order.txHash && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">Celo Mainnet Tx</dt>
                  <dd>
                    <a
                      href={celoscanTxUrl(order.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                    >
                      {shortAddr(order.txHash)} <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap gap-2">
              {embedded ? (
                <button
                  type="button"
                  onClick={() =>
                    window.parent.postMessage({ type: 'TILLFX_CHECKOUT_CLOSE' }, '*')
                  }
                  className="flex-1 cursor-pointer rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-black"
                >
                  Return to Storefront
                </button>
              ) : (
                <Link
                  href="/proof"
                  className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-center text-sm font-semibold text-black"
                >
                  View On-Chain Proof →
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5">
            {/* Payment Method Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setTab('wallet');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition-colors ${
                  tab === 'wallet'
                    ? 'bg-[var(--surface)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:text-white'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" /> Celo Wallet
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('bank');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition-colors ${
                  tab === 'bank'
                    ? 'bg-[var(--surface)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:text-white'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" /> Bank Transfer
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('x402');
                  setError(null);
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition-colors ${
                  tab === 'x402'
                    ? 'bg-[var(--surface)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:text-white'
                }`}
              >
                <Bot className="h-3.5 w-3.5" /> AI Agent x402
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* TAB 1: Celo Wallet (cNGN / USD₮ with ERC-8021 tag) */}
            {tab === 'wallet' && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedToken('CNGN')}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                      selectedToken === 'CNGN'
                        ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                        : 'border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--muted)]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-white">Pay with cNGN</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-[var(--accent)]">
                      {formatMinorUnits(order.amountNgnMinor)} cNGN
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">
                      Celo Native Naira
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedToken('USDT')}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                      selectedToken === 'USDT'
                        ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                        : 'border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--muted)]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-white">Pay with USD₮</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-[var(--accent)]">
                      {formatMinorUnits(order.amountUsdtMinor)} USD₮
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">
                      Celo Tether USD
                    </p>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={walletBusy}
                  onClick={() => void handleWalletPay()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
                >
                  {walletBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> {walletStatus || 'Processing…'}
                    </>
                  ) : (
                    <>
                      <Wallet className="h-4 w-4" /> Pay{' '}
                      {selectedToken === 'USDT'
                        ? `${formatMinorUnits(order.amountUsdtMinor)} USD₮`
                        : `${formatMinorUnits(order.amountNgnMinor)} cNGN`}{' '}
                      (MetaMask / MiniPay)
                    </>
                  )}
                </button>

                <p className="text-center font-mono text-[11px] text-[var(--muted)]">
                  Auto-attaches ERC-8021 tag <code className="text-white">{attributionTag}</code> on
                  Celo Mainnet (42220)
                </p>

                <form
                  onSubmit={handleManualConfirm}
                  className="space-y-2 border-t border-[var(--border)] pt-3"
                >
                  <p className="text-[11px] text-[var(--muted)]">
                    Paid from another wallet? Paste your Celo Mainnet tx hash to verify receipt:
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={manualTxHash}
                      onChange={(e) => setManualTxHash(e.target.value)}
                      placeholder="0x..."
                      className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={manualBusy || !manualTxHash.trim().startsWith('0x')}
                      className="cursor-pointer rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-white hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      {manualBusy ? 'Verifying…' : 'Verify Tx'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 2: Direct Nigerian Bank Transfer (Switch celo:usdt) */}
            {tab === 'bank' && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 p-4 text-xs text-[var(--muted)]">
                  Pay in Naira from <strong className="text-white">any Nigerian bank app</strong>{' '}
                  (GTBank, Access, OPay, Kuda, Zenith). Switch converts NGN and settles{' '}
                  <code className="text-[var(--accent)]">celo:usdt</code> directly into{' '}
                  <strong className="text-white">{shop.name}&apos;s</strong> Celo treasury wallet.
                </div>

                {onramp ? (
                  <div className="space-y-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Transfer Exact Amount Below
                      </span>
                      <span className="font-mono text-[var(--muted)]">{onramp.reference}</span>
                    </div>

                    <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono">
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--muted)]">Bank Name</span>
                        <span className="font-semibold text-white">
                          {onramp.bankName || 'Virtual Settlement Bank'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--muted)]">Account Number</span>
                        <button
                          type="button"
                          onClick={() => copyText('acct', onramp.accountNumber)}
                          className="flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[var(--accent)]"
                        >
                          {onramp.accountNumber}
                          <Copy className="h-3.5 w-3.5" />
                          {copiedKey === 'acct' && <span className="text-[10px]">Copied</span>}
                        </button>
                      </div>
                      {onramp.accountName && (
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--muted)]">Account Name</span>
                          <span className="text-white">{onramp.accountName}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between border-t border-[var(--border)] pt-2">
                        <span className="text-[var(--muted)]">Amount to Send</span>
                        <span className="text-sm font-bold text-white">
                          ₦{onramp.amountNgn.toLocaleString('en-NG')}
                        </span>
                      </div>
                      {onramp.expectedUsdt && (
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--muted)]">Merchant Receives</span>
                          <span className="text-[var(--accent)]">
                            {onramp.expectedUsdt} USD₮ (Celo)
                          </span>
                        </div>
                      )}
                    </div>

                    {onramp.expiresAt && (
                      <p className="text-[11px] text-[var(--muted)]">
                        Virtual account expires: {new Date(onramp.expiresAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={bankBusy}
                    onClick={() => void handleGenerateBankAccount()}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
                  >
                    {bankBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Generating Virtual Bank
                        Account…
                      </>
                    ) : (
                      <>
                        <Building2 className="h-4 w-4" /> Generate Nigerian Bank Account (₦
                        {Math.ceil(ngnDisplay).toLocaleString('en-NG')})
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* TAB 3: AI Agent x402 (x402.celo.org) */}
            {tab === 'x402' && (
              <div className="mt-4 space-y-3 text-xs">
                <p className="text-[var(--muted)]">
                  Autonomous AI agents pay this order over HTTP <code className="text-white">402</code>{' '}
                  via Celo&apos;s hosted facilitator (<code className="text-white">api.x402.celo.org</code>)
                  in either <strong className="text-white">cNGN (Permit2)</strong> or{' '}
                  <strong className="text-white">USD₮ (EIP-3009)</strong>.
                </p>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase text-[var(--muted)]">
                      x402 Payment Endpoint
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('x402url', x402Url)}
                      className="flex cursor-pointer items-center gap-1 text-[var(--accent)] hover:underline"
                    >
                      <Copy className="h-3 w-3" /> {copiedKey === 'x402url' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-1 break-all text-white">{x402Url}</p>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-white/90">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase text-[var(--muted)]">
                      Run Demo AI Buyer Agent
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'x402cmd',
                          `pnpm --filter tillfx-web exec tsx ../scripts/demo-x402-buyer.ts ${x402Url}`,
                        )
                      }
                      className="flex cursor-pointer items-center gap-1 text-[var(--accent)] hover:underline"
                    >
                      <Copy className="h-3 w-3" /> {copiedKey === 'x402cmd' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap text-[var(--accent)]">
                    {`pnpm --filter tillfx-web exec tsx ../scripts/demo-x402-buyer.ts ${x402Url}`}
                  </pre>
                </div>

                <button
                  type="button"
                  disabled={x402Loading}
                  onClick={() => void handleInspectX402()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-4 py-2.5 text-xs font-semibold text-[var(--accent)] hover:opacity-90 disabled:opacity-50"
                >
                  <Bot className="h-4 w-4" />
                  {x402Loading ? 'Requesting HTTP 402 Challenge…' : 'Inspect Live HTTP 402 Challenge'}
                </button>

                {x402Challenge !== null && (
                  <pre className="max-h-56 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[10px] text-white/90">
                    {JSON.stringify(x402Challenge, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
