'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';

interface MerchantSummary {
  id: string;
  email: string;
  businessName: string;
}

const PUBLIC_LINKS = [
  { href: '/demo-shop', label: 'Demo Shop' },
  { href: '/till', label: 'QR Till' },
  { href: '/proof', label: 'On-Chain Proof' },
];

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [merchant, setMerchant] = useState<MerchantSummary | null>(null);
  const [checked, setChecked] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setMerchant(d.merchant ?? null))
      .catch(() => setMerchant(null))
      .finally(() => setChecked(true));
  }, [pathname]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMerchant(null);
    router.push('/');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
        <div className="flex items-center gap-8">
          <BrandLogo />
          <nav className="hidden items-center gap-1 md:flex">
            {PUBLIC_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--panel)] text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            {merchant && (
              <Link
                href="/dashboard"
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  pathname.startsWith('/dashboard')
                    ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Dashboard
              </Link>
            )}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          {!checked ? (
            <div className="h-9 w-36 rounded-full bg-[var(--panel)]" />
          ) : merchant ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3.5 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--brand)]"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--forest)] font-display text-xs font-bold text-[var(--mint)]">
                  {merchant.businessName.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[140px] truncate">{merchant.businessName}</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                title="Sign out"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--panel)]"
              >
                Log in
              </Link>
              <Link
                href="/login?mode=register"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand)]"
              >
                Open account <ArrowUpRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[var(--border)] text-[var(--ink)] md:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--border)] bg-white px-5 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {PUBLIC_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--panel)]"
              >
                {link.label}
              </Link>
            ))}
            {merchant ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[var(--brand-soft)] px-3 py-2 text-sm font-semibold text-[var(--brand)]"
                >
                  Dashboard ({merchant.businessName})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleLogout();
                  }}
                  className="rounded-xl px-3 py-2 text-left text-sm font-medium text-[var(--danger)]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full border border-[var(--border)] py-2.5 text-center text-sm font-semibold text-[var(--ink)]"
                >
                  Log in
                </Link>
                <Link
                  href="/login?mode=register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full bg-[var(--forest)] py-2.5 text-center text-sm font-semibold text-white"
                >
                  Open account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
