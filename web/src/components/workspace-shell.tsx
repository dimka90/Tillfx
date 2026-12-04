'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Landmark,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Sparkles,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';
import { useTillFXTheme } from '@/components/theme-provider';

export type WorkspaceNavKey = 'dashboard' | 'checkout' | 'cashout' | 'agent' | 'shop' | 'proof';

export interface WorkspaceMerchant {
  id: string;
  email: string;
  businessName: string;
  walletAddress: string | null;
}

interface WorkspaceShellProps {
  activeNav: WorkspaceNavKey;
  merchant: WorkspaceMerchant | null;
  fallbackWallet?: string | null;
  onSelectDashboardTab?: (tab: 'dashboard' | 'cashout' | 'agent' | 'shop') => void;
  children: ReactNode;
}

function shortAddr(addr: string) {
  if (addr.length < 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function WorkspaceShell({
  activeNav,
  merchant: serverMerchant,
  fallbackWallet = null,
  onSelectDashboardTab,
  children,
}: WorkspaceShellProps) {
  const { merchant: clientMerchant, openAuthModal, logout } = useTillFXAuth();
  const { theme, toggleTheme } = useTillFXTheme();
  const merchant = clientMerchant ?? serverMerchant;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState(false);

  const displayWallet = merchant?.walletAddress ?? fallbackWallet ?? null;

  function copyWallet() {
    if (!displayWallet) return;
    void navigator.clipboard.writeText(displayWallet);
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 1600);
  }

  function renderNavContent(closeDrawer?: () => void) {
    const itemClass = (active: boolean) =>
      `flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors ${
        active
          ? 'bg-[#f1f3f2] font-semibold text-[var(--ink)]'
          : 'font-medium text-[#525c59] hover:bg-[#f6f7f6] hover:text-[var(--ink)]'
      }`;

    const renderDashboardNav = (
      tabKey: 'dashboard' | 'cashout' | 'agent' | 'shop',
      label: string,
      Icon: typeof LayoutGrid,
    ) => {
      const active = activeNav === tabKey;
      const href = tabKey === 'dashboard' ? '/dashboard' : `/dashboard?tab=${tabKey}`;

      if (onSelectDashboardTab) {
        return (
          <button
            type="button"
            onClick={() => {
              onSelectDashboardTab(tabKey);
              closeDrawer?.();
            }}
            className={itemClass(active)}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
            <span>{label}</span>
          </button>
        );
      }

      return (
        <Link href={href} onClick={closeDrawer} className={itemClass(active)}>
          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
          <span>{label}</span>
        </Link>
      );
    };

    return (
      <div className="flex h-full flex-col justify-between bg-white px-3.5 py-5">
        <div>
          <div className="px-2 pb-6">
            <BrandLogo href="/" />
          </div>

          <nav aria-label="Workspace navigation" className="space-y-1">
            {renderDashboardNav('dashboard', 'Dashboard', LayoutGrid)}

            <Link
              href="/till"
              onClick={closeDrawer}
              className={itemClass(activeNav === 'checkout')}
            >
              <ScanLine className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
              <span>Checkout</span>
            </Link>

            {renderDashboardNav('cashout', 'Bank', Landmark)}
            {renderDashboardNav('agent', 'AI agent', Sparkles)}
            {renderDashboardNav('shop', 'My shop', Store)}
          </nav>
        </div>

        {/* Minimal Pinned Footer */}
        <div className="space-y-3 border-t border-[#eff2f0] px-1 pt-4">
          {displayWallet && (
            <button
              type="button"
              onClick={copyWallet}
              className="flex w-full cursor-pointer items-center justify-between text-xs text-[#697370] transition-colors hover:text-[var(--ink)]"
            >
              <span>Wallet</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-[var(--ink)]">
                {shortAddr(displayWallet)}
                {copiedWallet ? (
                  <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#8a9490]" />
                )}
              </span>
            </button>
          )}

          {merchant ? (
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#eff2f0] font-display text-xs font-bold text-[var(--ink)]">
                  {merchant.businessName.slice(0, 1).toUpperCase()}
                </span>
                <span className="truncate text-[12.5px] font-medium text-[var(--ink)]">
                  {merchant.email}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-[#f2f4f3] text-[var(--ink)] transition-colors hover:bg-[#e6eae8]"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 text-[#f4b740]" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Sign out"
                  aria-label="Sign out"
                  className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-[#737e7a] transition-colors hover:bg-[#f6f7f6] hover:text-[var(--danger)]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openAuthModal('/dashboard')}
                className="flex-1 cursor-pointer rounded-xl bg-[var(--ink)] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#232a27]"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#f2f4f3] text-[var(--ink)] transition-colors hover:bg-[#e6eae8]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-[#f4b740]" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f6f7f6] text-[var(--ink)]">
      <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 border-r border-[#eaeceb] bg-white lg:block">
        {renderNavContent()}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#eaeceb] bg-white/95 px-4 backdrop-blur-xs lg:hidden">
          <BrandLogo href="/" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-[#eaeceb] text-[var(--ink)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#f4b740]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-[#eaeceb] text-[var(--ink)]"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-black/35 backdrop-blur-xs lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <div className="relative h-full w-[256px] bg-white shadow-2xl">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 z-10 grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#697370] hover:bg-[#f3f5f4]"
              >
                <X className="h-4 w-4" />
              </button>
              {renderNavContent(() => setMobileNavOpen(false))}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[780px] flex-1 px-4 pt-5 pb-10 sm:px-6 sm:pt-6 sm:pb-12">
          {children}
        </main>
      </div>
    </div>
  );
}
