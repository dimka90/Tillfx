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
      className={`group inline-flex cursor-pointer items-center gap-4 rounded-full px-7 py-4 text-[15px] font-semibold tracking-[-0.01em] transition-all ${
        variant === 'emerald'
          ? 'bg-[var(--brand)] text-white shadow-[0_8px_24px_rgba(18,128,95,0.22)] hover:bg-[var(--brand-hover)]'
          : 'bg-[var(--ink)] text-white hover:bg-[var(--brand)]'
      }`}
    >
      <span>{label}</span>
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
