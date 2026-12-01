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
      className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors ${
        variant === 'emerald'
          ? 'bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]'
          : 'bg-[var(--ink)] text-white hover:bg-[var(--brand)]'
      }`}
    >
      {label} <ArrowRight className="h-4 w-4" />
    </button>
  );
}
