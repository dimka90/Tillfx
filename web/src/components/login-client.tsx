'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/dashboard';
  const { merchant, privyEnabled, openAuthModal, refreshMerchant } = useTillFXAuth();

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'email' | 'wallet' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (merchant) {
      router.push(nextPath);
    }
  }, [merchant, nextPath, router]);

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy('email');
    try {
      const res = await fetch('/api/auth/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not sign in with email');
      await refreshMerchant();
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
      setError('No browser wallet detected (MetaMask / MiniPay). Enter your email above to continue instantly.');
      return;
    }
    setBusy('wallet');
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const address = accounts[0];
      if (!address) throw new Error('No wallet selected.');
      const message = `Sign in to TillFX on Celo Mainnet\nWallet: ${address}\nTime: ${new Date().toISOString()}`;
      const signature = (await eth.request({
        method: 'personal_sign',
        params: [message, address],
      })) as string;
      const res = await fetch('/api/auth/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, message, signature }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Wallet sign-in failed');
      await refreshMerchant();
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
      await refreshMerchant();
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open demo account');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf7]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <BrandLogo />
        <Link
          href="/"
          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
        >
          ← Back to home
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[392px] rounded-[28px] border border-[var(--border)] bg-white p-7 shadow-[0_24px_64px_rgba(17,21,20,0.08)] sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--brand)] font-display text-lg font-extrabold text-white shadow-sm">
              TF
            </div>
            <h1 className="mt-4 font-display text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              Welcome to TillFX
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Log in or create an account. Nothing to install.
            </p>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#f5d0cf] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {privyEnabled ? (
            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => openAuthModal(nextPath)}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ink)] py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)]"
              >
                Continue with Google, Email, or Wallet <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDemoAccess()}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--panel)] py-2.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
              >
                {busy === 'demo' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
                )}
                1-Click Judge Demo (Lagos Craft Roasters)
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-2.5">
              {/* Continue with Google */}
              <button
                type="button"
                onClick={() =>
                  setError(
                    'Google 1-click sign-in activates once NEXT_PUBLIC_PRIVY_APP_ID is added to .env. Use passwordless email or wallet below right now.',
                  )
                }
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--panel)]"
              >
                <span className="inline-flex items-center gap-3">
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.28a12 12 0 0 0 0 10.78l4-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.09C6.23 6.86 8.88 4.75 12 4.75z"
                    />
                  </svg>
                  Google
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
              </button>

              {/* Single-row passwordless email input */}
              <form
                onSubmit={handleEmailSubmit}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2 transition-all focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/15"
              >
                <Mail className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/70 outline-none"
                />
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)] disabled:opacity-50"
                >
                  {busy === 'email' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    'Submit'
                  )}
                </button>
              </form>

              {/* Continue with a wallet */}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleWalletAuth()}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--panel)] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-3">
                  <Wallet className="h-4 w-4 text-[var(--brand)]" />
                  Continue with a wallet
                </span>
                {busy === 'wallet' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                )}
              </button>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleDemoAccess()}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--panel)] py-2.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] disabled:opacity-50"
                >
                  {busy === 'demo' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
                  )}
                  1-Click Judge Demo (Lagos Craft Roasters)
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[var(--muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" />
            <span>Passwordless · Set up your business after signing in</span>
          </div>
        </div>
      </main>
    </div>
  );
}
