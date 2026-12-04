'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Check,
  ChevronDown,
  Copy,
  Landmark,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';
import { useTillFXTheme } from '@/components/theme-provider';

const PUBLIC_LINKS = [
  { href: '/#business', label: 'Business' },
  { href: '/#agents', label: 'Agents' },
  { href: '/demo-shop', label: 'Demo shop' },
  { href: '/till', label: 'QR Till' },
  { href: '/proof', label: 'Proof of payment' },
];

const AUTH_LINKS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/till', label: 'Checkout' },
  { href: '/demo-shop', label: 'Demo shop' },
  { href: '/proof', label: 'Proof of payment' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'T';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function shortAddr(addr: string): string {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function TopNav() {
  const pathname = usePathname();
  const { merchant, loading, openAuthModal, logout } = useTillFXAuth();
  const { theme, toggleTheme } = useTillFXTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAccountOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  function copyWallet(addr: string) {
    void navigator.clipboard.writeText(addr);
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 1600);
  }

  const navLinks = merchant ? AUTH_LINKS : PUBLIC_LINKS;

  return (
    <header className="sticky top-0 z-30 bg-[#fafaf7]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1260px] items-center justify-between gap-5 px-5 py-4.5 sm:px-8 lg:px-10">
        <BrandLogo href={merchant ? '/dashboard' : '/'} />

        {/* Centered floating white capsule nav pill */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-[#e5ebe7] bg-white px-3 py-2 shadow-[0_2px_12px_rgba(17,21,20,0.035)] md:flex"
        >
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-4 py-1.5 text-[15px] font-medium tracking-[-0.01em] transition-colors ${
                  active
                    ? 'bg-[var(--panel)] font-semibold text-[var(--ink)]'
                    : 'text-[#161c1a] hover:bg-[var(--panel)]/80 hover:text-[var(--ink)]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[#e5ebe7] bg-white text-[var(--ink)] shadow-[0_2px_10px_rgba(17,21,20,0.035)] transition-colors hover:border-[#cfd6d3]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#f4b740]" />
            ) : (
              <Moon className="h-4 w-4 text-[#525c59]" />
            )}
          </button>

          {loading ? (
            <div className="h-10 w-36 rounded-full bg-[var(--panel)]" />
          ) : merchant ? (
            <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e5ebe7] bg-white py-1.5 pl-1.5 pr-3 text-[14px] font-semibold text-[var(--ink)] shadow-[0_2px_10px_rgba(17,21,20,0.035)] transition-all hover:border-[#cfd6d3]"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--ink)] font-display text-[11px] font-bold tracking-tight text-white">
                    {getInitials(merchant.businessName)}
                  </span>
                  <span className="max-w-[140px] truncate">{merchant.businessName}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#737e7a] transition-transform ${
                      accountOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {accountOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-[#eaeceb] bg-white p-1.5 shadow-[0_14px_38px_rgba(17,21,20,0.12)]"
                  >
                    {/* Account Identity Header */}
                    <div className="px-3 py-2.5">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                        {merchant.businessName}
                      </p>
                      <p className="truncate text-xs text-[#6d7774]">{merchant.email}</p>
                      {merchant.walletAddress && (
                        <button
                          type="button"
                          onClick={() => copyWallet(merchant.walletAddress!)}
                          className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f4f6f5] px-2 py-1 font-mono text-[11px] font-medium text-[#525c59] transition-colors hover:bg-[#eaeeec] hover:text-[var(--ink)]"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                          <span>{shortAddr(merchant.walletAddress)}</span>
                          {copiedWallet ? (
                            <Check className="h-3 w-3 text-[var(--brand)]" />
                          ) : (
                            <Copy className="h-3 w-3 text-[#8a9490]" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="my-1 border-t border-[#f0f2f1]" />

                    {/* Workspace Quick Links */}
                    <div className="space-y-0.5">
                      <Link
                        href="/dashboard"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[#f6f7f6]"
                      >
                        <LayoutGrid className="h-4 w-4 text-[#6d7774]" />
                        Dashboard
                      </Link>
                      <Link
                        href="/till"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[#f6f7f6]"
                      >
                        <ScanLine className="h-4 w-4 text-[#6d7774]" />
                        Checkout
                      </Link>
                      <Link
                        href="/dashboard?tab=cashout"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[#f6f7f6]"
                      >
                        <Landmark className="h-4 w-4 text-[#6d7774]" />
                        Bank
                      </Link>
                      <Link
                        href="/dashboard?tab=shop"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[#f6f7f6]"
                      >
                        <Store className="h-4 w-4 text-[#6d7774]" />
                        My shop
                      </Link>
                    </div>

                    <div className="my-1 border-t border-[#f0f2f1]" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        void logout();
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[#525c59] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-full px-4 py-2 text-[14.5px] font-medium text-[var(--ink)] transition-colors hover:bg-black/5"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="cursor-pointer rounded-full bg-[var(--ink)] px-5 py-2 text-[14.5px] font-semibold text-white shadow-[0_4px_12px_rgba(17,21,20,0.12)] transition-colors hover:bg-[#232a27]"
              >
                Get started
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-white text-[var(--ink)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#f4b740]" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-white text-[var(--ink)]"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-y border-[var(--border)] bg-white px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1.5">
            {navLinks.map((link) => (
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
              <div className="mt-2 space-y-2 border-t border-[#f0f2f1] pt-3">
                <div className="flex items-center gap-2.5 px-1">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ink)] font-display text-xs font-bold text-white">
                    {getInitials(merchant.businessName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--ink)]">
                      {merchant.businessName}
                    </p>
                    <p className="truncate text-xs text-[#6d7774]">{merchant.email}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl bg-[var(--ink)] py-2.5 text-center text-[14px] font-semibold text-white"
                  >
                    Open Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="cursor-pointer rounded-xl border border-[#e0e4e2] px-4 py-2.5 text-[14px] font-medium text-[#525c59] hover:text-[var(--danger)]"
                  >
                    Sign out
                  </button>
                </div>
              </div>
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
