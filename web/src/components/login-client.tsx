'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const nextPath = searchParams.get('next') || '/dashboard';

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [walletAddress, setWalletAddress] = useState('');

  const [busy, setBusy] = useState<'form' | 'wallet' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy('form');
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              businessName,
              email,
              password,
              ...(walletAddress.trim() ? { walletAddress: walletAddress.trim() } : {}),
            }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Authentication failed');
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }

  async function handleWalletAuth() {
    setError(null);
    const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
    if (!eth) {
      setError('No browser wallet detected (MetaMask / MiniPay / Rabby). Sign up with email above instead.');
      return;
    }

    setBusy('wallet');
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const address = accounts[0];
      if (!address) throw new Error('No wallet account selected.');

      const message = `Sign in to TillFX Merchant Portal on Celo Mainnet\nWallet: ${address}\nTimestamp: ${new Date().toISOString()}`;
      const signature = (await eth.request({
        method: 'personal_sign',
        params: [message, address],
      })) as string;

      const res = await fetch('/api/auth/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          message,
          signature,
          ...(businessName.trim() ? { businessName: businessName.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Wallet sign-in failed');
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet sign-in cancelled');
    } finally {
      setBusy(null);
    }
  }

  async function handleDemoAccess() {
    setError(null);
    setBusy('demo');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demo: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Demo access failed');
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open demo account');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Deep Forest Editorial Brand Panel */}
      <aside className="hidden flex-col justify-between bg-[var(--forest)] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <BrandLogo dark />

        <div className="max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 font-mono text-xs text-[var(--mint)]">
            <ShieldCheck className="h-3.5 w-3.5" /> Celo Mainnet · Agent #10199
          </span>
          <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em]">
            Your business treasury, protected on-chain.
          </h1>
          <p className="text-sm leading-relaxed text-white/75">
            Register once to accept Nigerian bank transfers, cNGN, USD₮, and x402 agent payments —
            with every supplier payout locked on <code className="text-[var(--mint)]">TillFXRegistry</code>{' '}
            and capped by Altana session keys.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-white/85">
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-[var(--mint)]" />
              Non-custodial Altana Smart Agentic Wallet
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-[var(--mint)]" />
              Live Textile FX USD₮ ↔ cNGN settlement
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-[var(--mint)]" />
              Direct Nigerian NUBAN cash-out via Switch
            </li>
          </ul>
        </div>

        <p className="font-mono text-xs text-white/50">
          ERC-8021 Attribution: celo_5fd48c169d70
        </p>
      </aside>

      {/* Right Crisp White Auth Form */}
      <main className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>

          {/* Mode Toggle */}
          <div className="inline-grid w-full grid-cols-2 rounded-full bg-[var(--panel)] p-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`cursor-pointer rounded-full py-2.5 transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`cursor-pointer rounded-full py-2.5 transition-colors ${
                mode === 'register'
                  ? 'bg-white text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              Create account
            </button>
          </div>

          <div className="mt-7">
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
              {mode === 'register' ? 'Open your TillFX account.' : 'Welcome back.'}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              {mode === 'register'
                ? 'Set up your merchant workspace in seconds — or connect your Celo wallet.'
                : 'Sign in to manage your shops, Altana guardrails, suppliers, and bank payouts.'}
            </p>
          </div>

          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <label className="block text-xs font-semibold text-[var(--ink)]">
                Business Name
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Lagos Craft Roasters"
                  className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-sm text-[var(--ink)] outline-none transition-colors focus:border-[var(--brand)]"
                />
              </label>
            )}

            <label className="block text-xs font-semibold text-[var(--ink)]">
              Business Email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourbusiness.ng"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-sm text-[var(--ink)] outline-none transition-colors focus:border-[var(--brand)]"
              />
            </label>

            <label className="block text-xs font-semibold text-[var(--ink)]">
              Password
              <input
                required
                type="password"
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-sm text-[var(--ink)] outline-none transition-colors focus:border-[var(--brand)]"
              />
            </label>

            {mode === 'register' && (
              <label className="block text-xs font-semibold text-[var(--ink)]">
                Celo Payout Wallet <span className="font-normal text-[var(--muted)]">(optional)</span>
                <input
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  placeholder="0x... (defaults to your Altana smart wallet)"
                  className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-3 font-mono text-xs text-[var(--ink)] outline-none transition-colors focus:border-[var(--brand)] focus:bg-white"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--forest)] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)] disabled:opacity-50"
            >
              {busy === 'form' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'register' ? 'Creating account…' : 'Signing in…'}
                </>
              ) : (
                <>
                  {mode === 'register' ? 'Create merchant account' : 'Sign in to Dashboard'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-[var(--muted)]">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span>or continue with</span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleWalletAuth()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50"
            >
              {busy === 'wallet' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wallet className="h-4 w-4 text-[var(--brand)]" />
              )}
              Continue with Celo Wallet (MetaMask / MiniPay)
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDemoAccess()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--panel)] px-5 py-3 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] disabled:opacity-50"
            >
              {busy === 'demo' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
              )}
              Quick Judge Preview (Sign in as Lagos Craft Roasters)
            </button>
          </div>

          <p className="mt-7 text-center text-xs text-[var(--muted)]">
            <Link href="/" className="font-medium hover:text-[var(--ink)]">
              ← Back to homepage
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
