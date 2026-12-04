'use client';

import { useState } from 'react';
import {
  ArrowLeftRight,
  Code2,
  KeyRound,
  Landmark,
  Network,
  Pause,
  Play,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

interface MarqueeItem {
  label: string;
  icon: LucideIcon;
  badge?: string;
}

const ITEMS: MarqueeItem[] = [
  { label: '367 Nigerian banks', icon: Landmark },
  { label: 'Receive USDT & cNGN', icon: Wallet },
  { label: 'Agent payments', icon: Network, badge: 'x402' },
  { label: 'Invoices & checkout', icon: ReceiptText },
  { label: 'QR Shop Till', icon: QrCode },
  { label: '5-Layer Scam Guard', icon: ShieldCheck },
  { label: 'Altana spend caps', icon: KeyRound },
  { label: 'Live Textile FX', icon: ArrowLeftRight },
  { label: '2-line checkout.js', icon: Code2 },
];

export function HeroFeatureMarquee() {
  const [paused, setPaused] = useState(false);

  return (
    <div className="relative border-y border-[var(--border)] bg-white/90 py-5 backdrop-blur-xs">
      <div className="tillfx-marquee pr-20">
        <div
          className="tillfx-marquee-track items-center"
          style={{ animationPlayState: paused ? 'paused' : 'running' }}
        >
          {[...ITEMS, ...ITEMS].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.label}-${idx}`}
                className="inline-flex shrink-0 items-center gap-3.5 whitespace-nowrap"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border border-[#e3ebe7] bg-white text-[var(--brand)] shadow-[0_2px_6px_rgba(17,21,20,0.045)]">
                  <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
                </span>
                <span className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
                  {item.label}
                </span>
                {item.badge && (
                  <span className="rounded-full bg-[var(--brand)] px-3 py-1 font-mono text-[11.5px] font-bold tracking-tight text-white">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right-edge soft fade + circular Pause / Play toggle */}
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[#fafaf7] via-[#fafaf7]/95 to-transparent pl-12 pr-4 sm:pr-6">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          aria-label={paused ? 'Play feature carousel' : 'Pause feature carousel'}
          title={paused ? 'Resume' : 'Pause'}
          className="pointer-events-auto grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-[#dce6e1] bg-white text-[var(--brand)] shadow-xs transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
        >
          {paused ? (
            <Play className="h-4 w-4 translate-x-[0.5px]" strokeWidth={2.2} />
          ) : (
            <Pause className="h-4 w-4" strokeWidth={2.2} />
          )}
        </button>
      </div>
    </div>
  );
}
