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
    walletStatus: 'USDT settled on Celo.',
    walletFooter: 'One payment. Across Celo.',
    coinSymbol: '₦',
    invoiceCode: 'INVOICE #1042',
    invoiceAmount: '₦25,000',
    invoiceLabel: 'Paid in full',
    invoiceLinkLabel: 'Receipt verified',
    receiverEyebrow: 'YOU PAY',
    receiverTitle: 'Naira by bank transfer',
    receiverMajor: '₦25,000',
    receiverMinor: '.00',
    receiverStatus: 'USDT received in your treasury',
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
    <div className="relative mx-auto w-full max-w-[640px] select-none">
      {/* DESKTOP / TABLET ANIMATED ORBITAL CONSTELLATION */}
      <div className="relative hidden h-[550px] sm:block">
        {/* Subtle Ambient Mint-Sand Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-10 rounded-full bg-gradient-to-tr from-[#dff1e8]/75 via-[#f6f1e8]/50 to-transparent blur-3xl"
        />

        {/* Concentric Orbital SVG Rings + Orbiting Light Beads */}
        <svg
          aria-hidden="true"
          viewBox="0 0 640 550"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          {/* Outer solid hairline orbit */}
          <circle cx="295" cy="278" r="218" stroke="#dce9e2" strokeWidth="1.25" />

          {/* Inner slowly rotating dashed orbit */}
          <g className="tillfx-orbit-spin" style={{ transformOrigin: '295px 278px' }}>
            <circle
              cx="295"
              cy="278"
              r="158"
              stroke="#cde2d8"
              strokeWidth="1.2"
              strokeDasharray="4 6"
            />
            <circle cx="295" cy="120" r="3.8" fill="#12805f" opacity="0.55" />
          </g>

          {/* Outer slow-orbiting accent bead */}
          <g className="tillfx-orbit-spin-reverse" style={{ transformOrigin: '295px 278px' }}>
            <circle cx="513" cy="278" r="4.2" fill="#35d07f" opacity="0.65" />
          </g>
        </svg>

        {/* 1. TOP-LEFT WALLET CARD */}
        <div
          className={`tillfx-float absolute left-1 top-3 z-10 w-[314px] -rotate-[2.2deg] rounded-[24px] border bg-white p-6 transition-all duration-500 ${
            phase.converting
              ? 'border-[#b8dfd0] shadow-[0_22px_54px_rgba(18,128,95,0.11)]'
              : 'border-[#e4ebe7] shadow-[0_20px_50px_rgba(17,21,20,0.06)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              <Wallet className="h-4 w-4 text-[var(--muted)]" />
              YOUR WALLET
            </span>
            <span className="rounded-lg border border-[#d6ebe2] bg-[#eef8f3] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wide text-[var(--brand)] transition-colors duration-300">
              {phase.walletBadge}
            </span>
          </div>

          <p
            key={phase.walletAsset}
            className="tillfx-fade-swap mt-3.5 font-display text-[38px] font-bold leading-none tracking-[-0.035em] text-[#0d2d23]"
          >
            {phase.walletAsset}
          </p>

          <p
            key={phase.walletStatus}
            className="tillfx-fade-swap mt-2 text-[14.5px] text-[var(--muted)]"
          >
            {phase.walletStatus}
          </p>

          <div className="mt-5 flex items-center justify-between border-t border-[#eef2ef] pt-3.5 text-[12.5px] text-[var(--muted)]">
            <span>{phase.walletFooter}</span>
            <ArrowUpRight className="h-4 w-4 text-[var(--ink)]/75" />
          </div>
        </div>

        {/* 2. TOP-RIGHT FLOATING EMERALD COIN */}
        <div className="tillfx-float-coin absolute right-[76px] top-1 z-20">
          <div className="relative grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-[#16916d] to-[#0c6b50] text-white shadow-[0_14px_30px_rgba(18,128,95,0.34)] ring-4 ring-[#12805f]/10">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-white/25">
              <span
                key={phase.coinSymbol}
                className="tillfx-fade-swap font-display text-lg font-bold leading-none"
              >
                {phase.coinSymbol}
              </span>
            </span>
          </div>
        </div>

        {/* 3. MIDDLE-LEFT TILLFX BRAND BRIDGE PILL */}
        <div
          className={`absolute left-[62px] top-[236px] z-20 inline-flex items-center gap-4 rounded-2xl border-[1.5px] bg-white px-5 py-3 transition-all duration-500 ${
            phase.converting
              ? 'border-[var(--brand)] shadow-[0_14px_38px_rgba(18,128,95,0.18)] ring-4 ring-[#12805f]/10'
              : 'border-[#12805f]/65 shadow-[0_12px_30px_rgba(17,21,20,0.06)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--brand)] font-display text-[13px] font-bold text-white shadow-xs">
              TF
            </span>
            <span className="font-display text-[19px] font-bold tracking-[-0.035em] text-[var(--ink)]">
              TillFX
            </span>
          </div>

          <span className="h-8 w-px bg-[#e3eae6]" aria-hidden="true" />

          <div className="leading-tight">
            <p className="text-[11px] text-[var(--muted)]">Powered by</p>
            <p className="text-[12px] font-semibold text-[var(--ink)]">Celo &amp; Altana</p>
          </div>
        </div>

        {/* 4. MIDDLE-RIGHT TALL INVOICE CARD */}
        <Link
          href="/demo-shop"
          className="tillfx-float-delayed group absolute right-1 top-[96px] z-10 block w-[228px] rotate-[3deg] rounded-[24px] border border-[#e4ebe7] bg-white p-6 shadow-[0_20px_50px_rgba(17,21,20,0.06)] transition-all duration-300 hover:border-[var(--brand)]/50 hover:shadow-[0_24px_54px_rgba(18,128,95,0.12)]"
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#eaf5f0] text-[var(--brand)]">
              <ReceiptText className="h-5 w-5" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-[var(--ink)]/75 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>

          <p
            key={phase.invoiceCode}
            className="tillfx-fade-swap mt-6 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]"
          >
            {phase.invoiceCode}
          </p>

          <p
            key={phase.invoiceAmount}
            className="tillfx-fade-swap tnum mt-1.5 font-display text-[30px] font-bold leading-tight tracking-[-0.035em] text-[var(--ink)]"
          >
            {phase.invoiceAmount}
          </p>

          <p
            key={phase.invoiceLabel}
            className="tillfx-fade-swap mt-1 text-[13.5px] text-[var(--muted)]"
          >
            {phase.invoiceLabel}
          </p>

          <div className="mt-5 flex items-center justify-between border-t border-[#eef2ef] pt-3.5 text-[12.5px] font-semibold text-[var(--brand)]">
            <span>{phase.invoiceLinkLabel}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        {/* 5. BOTTOM-LEFT WIDE RECEIVER CARD (animates light-silver → solid crisp ink on settle) */}
        <div
          className={`tillfx-float-slow absolute bottom-[36px] left-[28px] z-10 w-[372px] -rotate-[1.4deg] rounded-[24px] border bg-white p-6 transition-all duration-500 ${
            !phase.converting
              ? 'border-[#b8dfd0] shadow-[0_24px_56px_rgba(18,128,95,0.11)]'
              : 'border-[#e4ebe7] shadow-[0_22px_52px_rgba(17,21,20,0.06)]'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#eaf5f0] text-[var(--brand)]">
              <Landmark className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                {phase.receiverEyebrow}
              </p>
              <p className="mt-0.5 text-[14.5px] font-semibold text-[var(--ink)]">
                {phase.receiverTitle}
              </p>
            </div>
          </div>

          <p className="tnum mt-5 font-display text-[40px] font-bold leading-none tracking-[-0.035em] transition-all duration-500">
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
                  ? 'text-[26px] text-[#111514]/12 transition-colors duration-500'
                  : 'text-[26px] text-[var(--muted)]/55 transition-colors duration-500'
              }
            >
              {phase.receiverMinor}
            </span>
          </p>

          <div className="mt-5 flex items-center gap-2.5 border-t border-[#eef2ef] pt-3.5 text-[13px]">
            {phase.converting ? (
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand)] opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#8fd4ba]" />
              </span>
            ) : (
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e4f5ee] text-[var(--brand)]">
                <Check className="h-3 w-3" strokeWidth={2.8} />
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
          className="group absolute bottom-0 right-1 z-20 inline-flex items-center gap-3.5 rounded-[20px] bg-[#0e7c5f] px-5 py-3.5 text-white shadow-[0_16px_38px_rgba(14,124,95,0.3)] transition-all duration-200 hover:bg-[#0b684f] hover:shadow-[0_20px_44px_rgba(14,124,95,0.36)]"
        >
          <StarburstIcon className="h-6 w-6 shrink-0 text-white/95 transition-transform duration-500 group-hover:rotate-45" />
          <div className="leading-tight">
            <p className="text-[14px] font-bold tracking-[-0.01em] text-white">
              Shops. Suppliers. Agents.
            </p>
            <p className="mt-0.5 text-[11.5px] text-white/85">
              One connection to real-world payments.
            </p>
          </div>
          <ArrowUpRight className="ml-1 h-4 w-4 shrink-0 text-white/90 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* MOBILE CLEAN RESPONSIVE STACK (Zero Overlap on Narrow Viewports) */}
      <div className="space-y-3 sm:hidden">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                YOUR WALLET
              </span>
              <span className="rounded-md bg-[#eef8f3] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                {phase.walletBadge}
              </span>
            </div>
            <p className="mt-2 font-display text-[26px] font-bold text-[#0d2d23]">
              {phase.walletAsset}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">{phase.walletStatus}</p>
          </div>

          <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-4 shadow-xs">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {phase.invoiceCode}
            </p>
            <p className="tnum mt-2 font-display text-[26px] font-bold text-[var(--ink)]">
              {phase.invoiceAmount}
            </p>
            <p className="mt-1 text-xs font-medium text-[var(--brand)]">
              {phase.invoiceLinkLabel} ↗
            </p>
          </div>
        </div>

        <div className="flex justify-center">
          <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[var(--brand)] bg-white px-4 py-2.5 shadow-xs">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--brand)] font-display text-[11px] font-bold text-white">
              TF
            </span>
            <span className="font-display text-[15px] font-bold text-[var(--ink)]">TillFX</span>
            <span className="h-4 w-px bg-[var(--border)]" />
            <span className="text-[11px] font-medium text-[var(--muted)]">Celo &amp; Altana</span>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#e4ebe7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {phase.receiverEyebrow}
              </p>
              <p className="text-sm font-semibold text-[var(--ink)]">{phase.receiverTitle}</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#eaf5f0] text-[var(--brand)]">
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
          <p className="mt-2.5 flex items-center gap-2 text-xs font-medium text-[var(--brand)]">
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
