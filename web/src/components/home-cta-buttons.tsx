'use client';

import { ArrowRight } from 'lucide-react';
import { useTillFXAuth } from '@/components/auth-provider';

export function StartTillFXButton({
  label = 'Start with TillFX',
  variant = 'emerald',
}: {
  label?: string;
  variant?: 'emerald' | 'dark';
}) {
  const { openAuthModal } = useTillFXAuth();

  return (
    <button
      type="button"
      onClick={() => openAuthModal('/dashboard')}
      className={`group inline-flex cursor-pointer items-center gap-4 rounded-full px-6 py-3.5 text-[13.5px] font-semibold tracking-[-0.01em] transition-all ${
        variant === 'emerald'
          ? 'bg-[var(--brand)] text-white shadow-[0_6px_20px_rgba(18,128,95,0.2)] hover:bg-[var(--brand-hover)]'
          : 'bg-[var(--ink)] text-white hover:bg-[var(--brand)]'
      }`}
    >
      <span>{label}</span>
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
