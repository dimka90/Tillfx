'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Menu, X } from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';

const CENTER_LINKS = [
  { href: '/#business', label: 'Business' },
  { href: '/#agents', label: 'Agents' },
  { href: '/demo-shop', label: 'Demo shop' },
  { href: '/till', label: 'QR Till' },
  { href: '/proof', label: 'Proof of payment' },
];

export function TopNav() {
  const pathname = usePathname();
  const { merchant, loading, openAuthModal, logout } = useTillFXAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)]/80 bg-[#fafaf7]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
        <BrandLogo />

        <nav className="hidden items-center gap-1 md:flex">
          {CENTER_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-white text-[var(--ink)] shadow-2xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {loading ? (
            <div className="h-9 w-36 rounded-full bg-[var(--panel)]" />
          ) : merchant ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--ink)] font-display text-[11px] font-bold text-[var(--mint)]">
                  {merchant.businessName.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[130px] truncate">{merchant.businessName}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3 py-2 text-xs font-medium text-[var(--muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold text-[var(--ink)] hover:bg-black/5"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-full bg-[var(--ink)] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--brand)]"
              >
                Get started
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-white text-[var(--ink)] md:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--border)] bg-white px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1.5">
            {CENTER_LINKS.map((link) => (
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
                  className="mt-1 rounded-xl bg-[var(--brand-soft)] px-3 py-2.5 text-sm font-semibold text-[var(--brand)]"
                >
                  Open Dashboard ({merchant.businessName})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout();
                  }}
                  className="rounded-xl px-3 py-2 text-left text-sm font-medium text-[var(--danger)]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('/dashboard');
                  }}
                  className="flex-1 cursor-pointer rounded-full border border-[var(--border-strong)] py-2.5 text-sm font-semibold text-[var(--ink)]"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('/dashboard');
                  }}
                  className="flex-1 cursor-pointer rounded-full bg-[var(--ink)] py-2.5 text-sm font-semibold text-white"
                >
                  Get started
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
