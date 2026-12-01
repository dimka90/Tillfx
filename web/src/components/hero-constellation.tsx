'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Landmark,
  ReceiptText,
  Wallet,
} from 'lucide-react';

interface ConstellationPhase {
  id: string;
  converting: boolean;
  walletBadge: string;
  walletAsset: string;
  walletStatus: string;
  walletFooter: string;
  coinSymbol: '$' | '₦';
  invoiceCode: string;
  invoiceAmount: string;
  invoiceLabel: string;
  invoiceLinkLabel: string;
  receiverEyebrow: string;
  receiverTitle: string;
  receiverMajor: string;
  receiverMinor: string;
  receiverStatus: string;
}

const PHASES: ConstellationPhase[] = [
  {
    id: 'ngn-converting',
    converting: true,
    walletBadge: 'CELO',
    walletAsset: 'USDT',
    walletStatus: 'Sending as naira...',
    walletFooter: 'One payment. Across Celo.',
    coinSymbol: '$',
    invoiceCode: 'INVOICE #1042',
    invoiceAmount: '₦25,000',
    invoiceLabel: 'Roastery order',
    invoiceLinkLabel: 'Naira or crypto',
    receiverEyebrow: 'RECEIVER GETS',
    receiverTitle: 'Naira in their bank',
    receiverMajor: '₦25,000',
    receiverMinor: '.00',
    receiverStatus: 'Converting USDT to naira...',
  },
  {
    id: 'ngn-settled',
    converting: false,
    walletBadge: 'CELO',
    walletAsset: 'USDT',
    walletStatus: 'Delivered as naira.',
    walletFooter: 'One payment. Across Celo.',
    coinSymbol: '₦',
    invoiceCode: 'INVOICE #1042',
    invoiceAmount: '₦25,000',
    invoiceLabel: 'Paid in full',
    invoiceLinkLabel: 'Receipt verified',
    receiverEyebrow: 'RECEIVER GETS',
    receiverTitle: 'Naira in their bank',
    receiverMajor: '₦25,000',
    receiverMinor: '.00',
    receiverStatus: 'Naira delivered',
  },
  {
    id: 'supplier-converting',
    converting: true,
    walletBadge: 'ALTANA',
    walletAsset: 'USDT',
    walletStatus: 'Swapping to cNGN...',
    walletFooter: 'Cap enforced · $25/wk',
    coinSymbol: '$',
    invoiceCode: 'BILL #208',
    invoiceAmount: '₦18,500',
    invoiceLabel: 'Verified supplier',
    invoiceLinkLabel: 'Registry locked',
    receiverEyebrow: 'SUPPLIER GETS',
    receiverTitle: 'cNGN in locked wallet',
    receiverMajor: '₦18,500',
    receiverMinor: '.00',
    receiverStatus: 'Quoting on Textile FX...',
  },
  {
    id: 'supplier-settled',
    converting: false,
    walletBadge: 'ALTANA',
    walletAsset: 'cNGN',
    walletStatus: 'Supplier bill settled.',
    walletFooter: 'Attributed via ERC-8021',
    coinSymbol: '₦',
    invoiceCode: 'BILL #208',
    invoiceAmount: '₦18,500',
    invoiceLabel: 'Settled on Celo',
    invoiceLinkLabel: 'View on-chain',
    receiverEyebrow: 'SUPPLIER GETS',
    receiverTitle: 'cNGN in locked wallet',
    receiverMajor: '₦18,500',
    receiverMinor: '.00',
    receiverStatus: 'Confirmed on Celo Mainnet',
  },
];

function StarburstIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5v19M2.5 12h19M5.28 5.28l13.44 13.44M18.72 5.28L5.28 18.72" />
    </svg>
  );
}

export function HeroConstellation() {
  const [phaseIdx, setPhaseIdx] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;

    const timer = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % PHASES.length);
    }, 2800);

    return () => window.clearInterval(timer);
  }, []);

  const phase = PHASES[phaseIdx];

  return (
    <div className="relative mx-auto w-full max-w-[590px] select-none">
      {/* DESKTOP / TABLET ANIMATED ORBITAL CONSTELLATION */}
      <div className="relative hidden h-[495px] sm:block">
        {/* Subtle Ambient Mint-Sand Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-12 rounded-full bg-gradient-to-tr from-[#dff1e8]/70 via-[#f6f1e8]/45 to-transparent blur-3xl"
        />

        {/* Concentric Orbital SVG Rings + Orbiting Light Beads */}
        <svg
          aria-hidden="true"
          viewBox="0 0 590 495"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          {/* Outer solid hairline orbit */}
          <circle cx="272" cy="252" r="196" stroke="#dce9e2" strokeWidth="1.2" />

          {/* Inner slowly rotating dashed orbit */}
          <g className="tillfx-orbit-spin" style={{ transformOrigin: '272px 252px' }}>
            <circle
              cx="272"
              cy="252"
              r="142"
              stroke="#cde2d8"
              strokeWidth="1.15"
              strokeDasharray="4 6"
            />
            <circle cx="272" cy="110" r="3.4" fill="#12805f" opacity="0.55" />
          </g>

          {/* Outer slow-orbiting accent bead */}
          <g className="tillfx-orbit-spin-reverse" style={{ transformOrigin: '272px 252px' }}>
            <circle cx="468" cy="252" r="3.8" fill="#35d07f" opacity="0.65" />
          </g>
        </svg>

        {/* 1. TOP-LEFT WALLET CARD */}
        <div
          className={`tillfx-float absolute left-2 top-3 z-10 w-[284px] -rotate-[2.4deg] rounded-[22px] border bg-white p-5 transition-all duration-500 ${
            phase.converting
              ? 'border-[#c4e3d6] shadow-[0_18px_46px_rgba(18,128,95,0.09)]'
              : 'border-[#e6ece9] shadow-[0_16px_42px_rgba(17,21,20,0.05)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              <Wallet className="h-3.5 w-3.5 text-[var(--muted)]" />
              YOUR WALLET
            </span>
            <span className="rounded-md border border-[#d6ebe2] bg-[#eef8f3] px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wide text-[var(--brand)]">
              {phase.walletBadge}
            </span>
          </div>

          <p
            key={phase.walletAsset}
            className="tillfx-fade-swap mt-3 font-display text-[33px] font-semibold leading-none tracking-[-0.03em] text-[#0d2d23]"
          >
            {phase.walletAsset}
          </p>

          <p
            key={phase.walletStatus}
            className="tillfx-fade-swap mt-1.5 text-[13px] text-[var(--muted)]"
          >
            {phase.walletStatus}
          </p>

          <div className="mt-4 flex items-center justify-between border-t border-[#eef2ef] pt-3 text-[11px] text-[var(--muted)]">
            <span>{phase.walletFooter}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink)]/70" />
          </div>
        </div>

        {/* 2. TOP-RIGHT FLOATING EMERALD COIN */}
        <div className="tillfx-float-coin absolute right-[72px] top-1 z-20">
          <div className="relative grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#16916d] to-[#0c6b50] text-white shadow-[0_12px_26px_rgba(18,128,95,0.3)] ring-4 ring-[#12805f]/10">
            <span className="grid h-9 w-9 place-items-center rounded-full border border-white/25">
              <span
                key={phase.coinSymbol}
                className="tillfx-fade-swap font-display text-[15px] font-bold leading-none"
              >
                {phase.coinSymbol}
              </span>
            </span>
          </div>
        </div>

        {/* 3. MIDDLE-LEFT TILLFX BRAND BRIDGE PILL */}
        <div
          className={`absolute left-[64px] top-[210px] z-20 inline-flex items-center gap-3.5 rounded-2xl border bg-white px-4 py-2.5 transition-all duration-500 ${
            phase.converting
              ? 'border-[#12805f]/70 shadow-[0_12px_32px_rgba(18,128,95,0.14)] ring-4 ring-[#12805f]/8'
              : 'border-[#e0e8e4] shadow-[0_10px_28px_rgba(17,21,20,0.05)]'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--brand)] font-display text-xs font-bold text-white shadow-xs">
              TF
            </span>
            <span className="font-display text-[17px] font-bold tracking-[-0.03em] text-[var(--ink)]">
              TillFX
            </span>
          </div>

          <span className="h-7 w-px bg-[#e6ece9]" aria-hidden="true" />

          <div className="leading-tight">
            <p className="text-[9.5px] text-[var(--muted)]">Powered by</p>
            <p className="text-[11px] font-semibold text-[var(--ink)]">Celo &amp; Altana</p>
          </div>
        </div>

        {/* 4. MIDDLE-RIGHT TALL INVOICE CARD */}
        <Link
          href="/demo-shop"
          className="tillfx-float-delayed group absolute right-2 top-[88px] z-10 block w-[206px] rotate-[3.2deg] rounded-[22px] border border-[#e6ece9] bg-white p-5 shadow-[0_16px_42px_rgba(17,21,20,0.05)] transition-all duration-300 hover:border-[var(--brand)]/50 hover:shadow-[0_20px_48px_rgba(18,128,95,0.11)]"
        >
          <div className="flex items-center justify-between">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#eaf5f0] text-[var(--brand)]">
              <ReceiptText className="h-4 w-4" />
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink)]/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>

          <p
            key={phase.invoiceCode}
            className="tillfx-fade-swap mt-5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]"
          >
            {phase.invoiceCode}
          </p>

          <p
            key={phase.invoiceAmount}
            className="tillfx-fade-swap tnum mt-1 font-display text-[25px] font-bold leading-tight tracking-[-0.03em] text-[var(--ink)]"
          >
            {phase.invoiceAmount}
          </p>

          <p
            key={phase.invoiceLabel}
            className="tillfx-fade-swap mt-1 text-[12px] text-[var(--muted)]"
          >
            {phase.invoiceLabel}
          </p>

          <div className="mt-5 flex items-center justify-between border-t border-[#eef2ef] pt-3 text-[11px] font-semibold text-[var(--brand)]">
            <span>{phase.invoiceLinkLabel}</span>
            <ArrowUpRight className="h-3 w-3" />
          </div>
        </Link>

        {/* 5. BOTTOM-LEFT WIDE RECEIVER CARD (animates light-silver → solid crisp ink on settle) */}
        <div
          className={`tillfx-float-slow absolute bottom-[34px] left-[28px] z-10 w-[338px] -rotate-[1.5deg] rounded-[22px] border bg-white p-5 transition-all duration-500 ${
            !phase.converting
              ? 'border-[#c4e3d6] shadow-[0_20px_48px_rgba(18,128,95,0.09)]'
              : 'border-[#e6ece9] shadow-[0_18px_44px_rgba(17,21,20,0.05)]'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#eaf5f0] text-[var(--brand)]">
              <Landmark className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                {phase.receiverEyebrow}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold text-[var(--ink)]">
                {phase.receiverTitle}
              </p>
            </div>
          </div>

          <p className="tnum mt-4 font-display text-[34px] font-bold leading-none tracking-[-0.03em] transition-all duration-500">
            <span
              className={
                phase.converting
                  ? 'text-[#111514]/22 transition-colors duration-500'
                  : 'text-[#111514] transition-colors duration-500'
              }
            >
              {phase.receiverMajor}
            </span>
            <span
              className={
                phase.converting
                  ? 'text-[22px] text-[#111514]/12 transition-colors duration-500'
                  : 'text-[22px] text-[var(--muted)]/55 transition-colors duration-500'
              }
            >
              {phase.receiverMinor}
            </span>
          </p>

          <div className="mt-4 flex items-center gap-2 border-t border-[#eef2ef] pt-3 text-[11.5px]">
            {phase.converting ? (
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand)] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8fd4ba]" />
              </span>
            ) : (
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#e4f5ee] text-[var(--brand)]">
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            )}
            <span
              key={phase.receiverStatus}
              className={`tillfx-fade-swap font-medium ${
                phase.converting ? 'text-[var(--muted)]' : 'text-[var(--brand)]'
              }`}
            >
              {phase.receiverStatus}
            </span>
          </div>
        </div>

        {/* 6. BOTTOM-RIGHT SOLID EMERALD PILL */}
        <Link
          href="#business"
          className="group absolute bottom-0 right-2 z-20 inline-flex items-center gap-3 rounded-[18px] bg-[#0e7c5f] px-4 py-3 text-white shadow-[0_14px_32px_rgba(14,124,95,0.26)] transition-all duration-200 hover:bg-[#0b684f] hover:shadow-[0_18px_38px_rgba(14,124,95,0.32)]"
        >
          <StarburstIcon className="h-5 w-5 shrink-0 text-white/95 transition-transform duration-500 group-hover:rotate-45" />
          <div className="leading-tight">
            <p className="text-[12.5px] font-bold tracking-[-0.01em] text-white">
              Shops. Suppliers. Agents.
            </p>
            <p className="mt-0.5 text-[10px] text-white/80">
              One connection to real-world payments.
            </p>
          </div>
          <ArrowUpRight className="ml-0.5 h-3.5 w-3.5 shrink-0 text-white/90 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* MOBILE CLEAN RESPONSIVE STACK */}
      <div className="space-y-3 sm:hidden">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                YOUR WALLET
              </span>
              <span className="rounded-md bg-[#eef8f3] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--brand)]">
                {phase.walletBadge}
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-semibold text-[#0d2d23]">
              {phase.walletAsset}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">{phase.walletStatus}</p>
          </div>

          <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-4 shadow-xs">
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {phase.invoiceCode}
            </p>
            <p className="tnum mt-2 font-display text-2xl font-bold text-[var(--ink)]">
              {phase.invoiceAmount}
            </p>
            <p className="mt-1 text-xs font-medium text-[var(--brand)]">
              {phase.invoiceLinkLabel} ↗
            </p>
          </div>
        </div>

        <div className="flex justify-center">
          <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#d6e7df] bg-white px-4 py-2 shadow-xs">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--brand)] font-display text-[11px] font-bold text-white">
              TF
            </span>
            <span className="font-display text-[15px] font-bold text-[var(--ink)]">TillFX</span>
            <span className="h-4 w-px bg-[var(--border)]" />
            <span className="text-[11px] font-medium text-[var(--muted)]">Celo &amp; Altana</span>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {phase.receiverEyebrow}
              </p>
              <p className="text-xs font-semibold text-[var(--ink)]">{phase.receiverTitle}</p>
            </div>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#eaf5f0] text-[var(--brand)]">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="tnum mt-3 font-display text-3xl font-bold">
            <span className={phase.converting ? 'text-[#111514]/25' : 'text-[#111514]'}>
              {phase.receiverMajor}
            </span>
            <span className={phase.converting ? 'text-xl text-[#111514]/15' : 'text-xl text-[var(--muted)]/60'}>
              {phase.receiverMinor}
            </span>
          </p>
          <p className="mt-2 flex items-center gap-2 text-xs font-medium text-[var(--brand)]">
            <span
              className={`h-2 w-2 rounded-full ${
                phase.converting ? 'animate-pulse bg-[#8fd4ba]' : 'bg-[var(--brand)]'
              }`}
            />
            {phase.receiverStatus}
          </p>
        </div>
      </div>
    </div>
  );
}
