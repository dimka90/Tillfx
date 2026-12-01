'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';

const LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/till', label: 'QR Till' },
  { href: '/demo-shop', label: 'Demo Shop' },
  { href: '/proof', label: 'On-Chain Proof' },
];

export function TopNav() {
  const pathname = usePathname();
  const tag = process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG ?? 'celo_5fd48c169d70';

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--accent)] font-bold text-black">
              TF
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">TillFX</span>
              <span className="ml-2 rounded bg-[var(--accent-dim)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent)]">
                CELO 42220
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--surface)] text-white'
                      : 'text-[var(--muted)] hover:text-white'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-[var(--accent)]/35 bg-[var(--accent-dim)] px-3 py-1 font-mono text-xs text-[var(--accent)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>ERC-8021: {tag}</span>
        </div>
      </div>
    </header>
  );
}
