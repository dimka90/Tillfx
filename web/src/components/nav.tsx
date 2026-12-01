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
    <header className="sticky top-0 z-30 bg-[#fafaf7]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1260px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8 lg:px-10">
        <BrandLogo />

        {/* Centered floating white capsule nav pill */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-0.5 rounded-full border border-[#e5ebe7] bg-white px-2 py-1 shadow-[0_2px_10px_rgba(17,21,20,0.03)] md:flex"
        >
          {CENTER_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium tracking-[-0.01em] transition-colors ${
                  active
                    ? 'bg-[var(--panel)] font-semibold text-[var(--ink)]'
                    : 'text-[#1c2220] hover:bg-[var(--panel)]/80 hover:text-[var(--ink)]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {loading ? (
            <div className="h-9 w-36 rounded-xl bg-[var(--panel)]" />
          ) : merchant ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[var(--ink)] shadow-2xs transition-colors hover:border-[var(--brand)]"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--ink)] font-display text-[11px] font-bold text-[var(--mint)]">
                  {merchant.businessName.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[140px] truncate">{merchant.businessName}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-xl px-3.5 py-2 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-black/5"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-[10px] bg-[var(--ink)] px-4.5 py-2 text-[13.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[var(--brand)]"
              >
                Get started
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-white text-[var(--ink)] md:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-y border-[var(--border)] bg-white px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1.5">
            {CENTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-[var(--ink)] hover:bg-[var(--panel)]"
              >
                {link.label}
              </Link>
            ))}
            {merchant ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="mt-1 rounded-xl bg-[var(--brand-soft)] px-3 py-2.5 text-[15px] font-semibold text-[var(--brand)]"
                >
                  Open Dashboard ({merchant.businessName})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout();
                  }}
                  className="rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-[var(--danger)]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('/dashboard');
                  }}
                  className="flex-1 cursor-pointer rounded-xl border border-[var(--border-strong)] py-2.5 text-[14.5px] font-semibold text-[var(--ink)]"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('/dashboard');
                  }}
                  className="flex-1 cursor-pointer rounded-xl bg-[var(--ink)] py-2.5 text-[14.5px] font-semibold text-white"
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
