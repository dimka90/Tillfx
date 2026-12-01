'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PrivyProvider, useLogin, usePrivy } from '@privy-io/react-auth';
import { celo } from 'viem/chains';
import {
  AlertTriangle,
  ChevronRight,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

export interface MerchantSession {
  id: string;
  email: string;
  businessName: string;
  walletAddress: string | null;
}

interface AuthContextValue {
  merchant: MerchantSession | null;
  loading: boolean;
  privyEnabled: boolean;
  openAuthModal: (redirectTo?: string) => void;
  refreshMerchant: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useTillFXAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useTillFXAuth must be used inside TillFXAuthProvider');
  }
  return ctx;
}

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

const POST_LOGIN_REDIRECT_KEY = 'tillfx_post_login_redirect';

function readPendingRedirect(): string | null {
  try {
    return window.sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
  } catch {
    return null;
  }
}

function savePendingRedirect(path: string) {
  try {
    window.sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, path);
  } catch {
    // Ignore storage quota / private mode issues
  }
}

function clearPendingRedirect() {
  try {
    window.sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Privy-powered bridge (used when NEXT_PUBLIC_PRIVY_APP_ID is configured).
 * Triggers the official Privy modal (Google first, Email OTP, Wallet + Embedded Celo Wallet)
 * and syncs authenticated sessions into TillFX's signed HttpOnly merchant cookie, then redirects
 * reliably into /dashboard across in-modal AND full-page Google OAuth flows.
 */
function PrivyAuthBridge({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { ready, authenticated, user, logout: privyLogout } = usePrivy();
  const [merchant, setMerchant] = useState<MerchantSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const redirectTargetRef = useRef<string | null>(null);
  const pendingOpenRef = useRef(false);
  const syncedKeyRef = useRef<string | null>(null);
  const redirectingRef = useRef(false);

  const refreshMerchant = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      setMerchant(data.merchant ?? null);
    } catch {
      setMerchant(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMerchant();
  }, [refreshMerchant]);

  const syncPrivyUser = useCallback(
    async (
      privyUser: {
        id: string;
        email?: { address: string };
        google?: { email?: string; name?: string | null };
        wallet?: { address: string };
        linkedAccounts?: ReadonlyArray<{ type: string; address?: string }>;
      },
      shouldRedirect: boolean,
    ) => {
      const linkedWallet = privyUser.linkedAccounts?.find(
        (acct) => acct.type === 'wallet' && typeof acct.address === 'string',
      )?.address;
      const walletAddress = privyUser.wallet?.address ?? linkedWallet ?? null;
      const pendingRedirect = readPendingRedirect();
      const willRedirect = shouldRedirect || Boolean(pendingRedirect);

      const syncKey = `${privyUser.id}:${walletAddress ?? ''}`;
      if (syncedKeyRef.current === syncKey && !willRedirect) return;
      syncedKeyRef.current = syncKey;

      if (willRedirect) {
        setStatusToast('Opening your TillFX dashboard…');
      }

      const email = privyUser.google?.email ?? privyUser.email?.address ?? null;
      const res = await fetch('/api/auth/privy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          privyUserId: privyUser.id,
          email,
          googleName: privyUser.google?.name ?? null,
          walletAddress,
        }),
      });
      if (!res.ok) {
        syncedKeyRef.current = null;
        setStatusToast(null);
        return;
      }

      const data = await res.json();
      setMerchant(data.merchant ?? null);

      const target = redirectTargetRef.current || pendingRedirect || '/dashboard';
      const alreadyOnTarget =
        typeof window !== 'undefined' && window.location.pathname === target;

      if (alreadyOnTarget) {
        redirectTargetRef.current = null;
        clearPendingRedirect();
        setStatusToast(null);
        return;
      }

      if (willRedirect && !redirectingRef.current) {
        redirectingRef.current = true;
        redirectTargetRef.current = null;
        clearPendingRedirect();
        // Hard navigation guarantees the newly set HttpOnly cookie reaches /dashboard SSR immediately
        window.location.assign(target);
      } else {
        setStatusToast(null);
      }
    },
    [],
  );

  const { login } = useLogin({
    onComplete: ({ user: completedUser }) => {
      const target = redirectTargetRef.current || readPendingRedirect() || '/dashboard';
      const shouldRedirect =
        typeof window !== 'undefined' && window.location.pathname !== target;
      if (shouldRedirect) {
        setStatusToast('Signing you in…');
      }
      void syncPrivyUser(completedUser, shouldRedirect);
    },
    onError: (err) => {
      setStatusToast(null);
      if (err !== 'exited_auth_flow') {
        console.warn('[TillFX Privy login]', err);
      }
    },
  });

  // If user clicked Sign in while Privy SDK was still loading on a slow network, open automatically once ready
  useEffect(() => {
    if (!ready || !pendingOpenRef.current) return;
    pendingOpenRef.current = false;
    setStatusToast(null);
    if (authenticated && user) {
      void syncPrivyUser(user, true);
    } else {
      login();
    }
  }, [ready, authenticated, user, login, syncPrivyUser]);

  useEffect(() => {
    if (!ready || loading || !authenticated || !user) return;
    const pendingRedirect = readPendingRedirect();
    if (pendingRedirect && pathname === pendingRedirect) {
      clearPendingRedirect();
    }
    const onAuthEntryPage = pathname === '/' || pathname === '/login';
    const shouldAutoRedirect =
      (Boolean(pendingRedirect) && pathname !== pendingRedirect) ||
      (!merchant && onAuthEntryPage);
    const linkedWallet = user.linkedAccounts?.find(
      (acct) => acct.type === 'wallet' && 'address' in acct && typeof acct.address === 'string',
    ) as { address?: string } | undefined;
    const currentWallet = user.wallet?.address ?? linkedWallet?.address ?? null;

    const needsSync =
      !merchant ||
      shouldAutoRedirect ||
      (currentWallet && merchant.walletAddress?.toLowerCase() !== currentWallet.toLowerCase());

    if (needsSync) {
      void syncPrivyUser(user, shouldAutoRedirect);
    }
  }, [ready, loading, authenticated, user, merchant, pathname, syncPrivyUser]);

  const openAuthModal = useCallback(
    (redirectTo = '/dashboard') => {
      if (merchant) {
        router.push(redirectTo);
        return;
      }
      redirectTargetRef.current = redirectTo;
      savePendingRedirect(redirectTo);
      if (!ready) {
        pendingOpenRef.current = true;
        setStatusToast('Connecting to Privy…');
        return;
      }
      if (authenticated && user) {
        void syncPrivyUser(user, true);
        return;
      }
      login();
    },
    [authenticated, login, merchant, ready, router, syncPrivyUser, user],
  );

  const logout = useCallback(async () => {
    syncedKeyRef.current = null;
    redirectingRef.current = false;
    pendingOpenRef.current = false;
    setStatusToast(null);
    clearPendingRedirect();
    await fetch('/api/auth/logout', { method: 'POST' });
    if (authenticated) {
      await privyLogout().catch(() => {});
    }
    setMerchant(null);
    window.location.assign('/');
  }, [authenticated, privyLogout]);

  return (
    <AuthContext.Provider
      value={{
        merchant,
        loading,
        privyEnabled: true,
        openAuthModal,
        refreshMerchant,
        logout,
      }}
    >
      {children}
      {statusToast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--border)] bg-[var(--ink)] px-5 py-2.5 text-xs font-semibold text-white shadow-xl">
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--mint)]" />
            {statusToast}
          </span>
        </div>
      )}
    </AuthContext.Provider>
  );
}

/**
 * Clean centered passwordless modal used when NEXT_PUBLIC_PRIVY_APP_ID is not yet set in .env.
 * Mirrors the exact zero-friction UX: Google, single-field email, or Celo wallet — no passwords,
 * no business-name questionnaire upfront.
 */
function LocalModalAuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [merchant, setMerchant] = useState<MerchantSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [redirectTo, setRedirectTo] = useState('/dashboard');

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'email' | 'wallet' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshMerchant = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      setMerchant(data.merchant ?? null);
    } catch {
      setMerchant(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMerchant();
  }, [refreshMerchant]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const openAuthModal = useCallback(
    (target = '/dashboard') => {
      if (merchant) {
        router.push(target);
        return;
      }
      setRedirectTo(target);
      setError(null);
      setOpen(true);
    },
    [merchant, router],
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMerchant(null);
    router.push('/');
    router.refresh();
  }, [router]);

  async function finishAuth(nextMerchant: MerchantSession) {
    setMerchant(nextMerchant);
    setOpen(false);
    router.push(redirectTo);
    router.refresh();
  }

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
      await finishAuth(data.merchant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }

  async function handleWalletLogin() {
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
      await finishAuth(data.merchant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet sign-in cancelled');
    } finally {
      setBusy(null);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setBusy('demo');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demo: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Demo login failed');
      await finishAuth(data.merchant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open demo account');
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        merchant,
        loading,
        privyEnabled: false,
        openAuthModal,
        refreshMerchant,
        logout,
      }}
    >
      {children}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111514]/45 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tillfx-auth-title"
            className="relative w-full max-w-[388px] rounded-[28px] border border-[var(--border)] bg-white p-7 shadow-[0_28px_80px_rgba(17,21,20,0.22)]"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close sign in"
              className="absolute right-5 top-5 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--brand)] font-display text-lg font-extrabold text-white shadow-sm">
                TF
              </div>
              <h2
                id="tillfx-auth-title"
                className="mt-4 font-display text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]"
              >
                Welcome to TillFX
              </h2>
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

            <div className="mt-6 space-y-2.5">
              {/* Continue with Google (activates seamlessly once NEXT_PUBLIC_PRIVY_APP_ID is configured) */}
              <button
                type="button"
                onClick={() =>
                  setError(
                    'Google 1-click sign-in activates once NEXT_PUBLIC_PRIVY_APP_ID is added to .env. Enter your email or wallet below right now.',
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

              {/* Single-row passwordless email entry (no password, no business name) */}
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
                onClick={() => void handleWalletLogin()}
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
                  onClick={() => void handleDemoLogin()}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--panel)] px-4 py-2.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] disabled:opacity-50"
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

            <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[var(--muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" />
              <span>Passwordless · Privy-ready</span>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function TillFXAuthProvider({ children }: { children: ReactNode }) {
  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim() || '';

  if (privyAppId) {
    return (
      <PrivyProvider
        appId={privyAppId}
        config={{
          loginMethods: ['google', 'email', 'wallet'],
          defaultChain: celo,
          supportedChains: [celo],
          embeddedWallets: {
            ethereum: { createOnLogin: 'users-without-wallets' },
          },
          appearance: {
            theme: 'light',
            accentColor: '#12805f',
            logo: '/tillfx-mark.svg',
            landingHeader: 'Welcome to TillFX',
            loginMessage: 'Log in or create an account. Nothing to install.',
            showWalletLoginFirst: false,
            walletChainType: 'ethereum-only',
          },
        }}
      >
        <PrivyAuthBridge>{children}</PrivyAuthBridge>
      </PrivyProvider>
    );
  }

  return <LocalModalAuthProvider>{children}</LocalModalAuthProvider>;
}
