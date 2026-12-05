'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LayoutGrid, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';

export function CheckoutTopBar({ isAuthenticated }: { isAuthenticated: boolean }) {
  const router = useRouter();

  function handleBack() {
    if (typeof window !== 'undefined') {
      const hasExternalReferrer =
        Boolean(document.referrer) && !document.referrer.startsWith(window.location.origin);
      if (!hasExternalReferrer && window.history.length > 1) {
        router.back();
        return;
      }
    }
    router.push(isAuthenticated ? '/dashboard' : '/');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#ecefed] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[960px] items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#e2e7e4] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <span className="hidden h-5 w-px bg-[#e6eae7] sm:inline-block" aria-hidden="true" />
          <BrandLogo href={isAuthenticated ? '/dashboard' : '/'} />
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated && (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e7e4] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-[#5c6663]" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef8f3] px-3 py-1.5 text-xs font-semibold text-[var(--brand)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Secured on Celo</span>
            <span className="sm:hidden">Celo</span>
          </span>
        </div>
      </div>
    </header>
  );
}
