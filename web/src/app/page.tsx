import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Building2,
  Check,
  ExternalLink,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { HomeCodeCard } from '@/components/home-code-card';
import { StartTillFXButton } from '@/components/home-cta-buttons';
import { TopNav } from '@/components/nav';
import { celoscanAddressUrl, celoscanTxUrl } from '@/lib/celo';

const TICKER_ITEMS = [
  { label: 'Nigerian bank transfers', badge: null },
  { label: 'Receive USD₮ & cNGN', badge: null },
  { label: 'Agent payments (x402)', badge: 'LIVE' },
  { label: '2-line checkout.js', badge: null },
  { label: 'QR Shop Till', badge: null },
  { label: '5-Layer Scam Guard', badge: null },
  { label: 'Altana EIP-7702 Caps', badge: null },
  { label: '367 Nigerian banks', badge: null },
];

const FAQS = [
  {
    q: 'What is TillFX?',
    a: 'TillFX is a multi-currency business till on Celo Mainnet. Customers pay via normal Nigerian bank transfer (Switch celo:usdt), Celo wallets (cNGN / USD₮), or AI agents over x402 — while your merchant treasury stays protected in USD₮ with an AI supplier bill-pay agent locked by 5 safety layers.',
  },
  {
    q: 'Do my customers need a crypto wallet to pay me?',
    a: 'No. Every checkout link, QR code, and embedded modal lets shoppers transfer Naira from any Nigerian bank app (GTBank, Access, OPay, Kuda, Zenith, Moniepoint). Switch settles USD₮ straight to your Celo treasury.',
  },
  {
    q: 'Can a malicious invoice trick the AI into draining my funds?',
    a: 'No. The LLM only parses untrusted text and has zero wallet or signing tools. Deterministic injection checks reject spoofed addresses, TillFXRegistry locks every verified supplier address on Celo Mainnet, and Altana EIP-7702 session keys cap weekly spending and block raw USD₮.transfer() on-chain.',
  },
  {
    q: 'How do merchants sign up?',
    a: 'Click Sign in or Get started from anywhere on the site — sign in with Google, Email, or your Celo wallet (MetaMask / MiniPay) with zero extensions required.',
  },
  {
    q: 'Is TillFX live on Celo Mainnet right now?',
    a: 'Yes. TillFXRegistry is deployed at 0x03d4…931e, ERC-8004 Agent #10199 is live on 8004scan.io, Altana Smart Wallet is provisioned at 0xc2eC…4C1d, and live Textile FX + Switch NGN quotes run directly against production endpoints.',
  },
];

export default function HomePage() {
  const registry =
    process.env.NEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS ||
    '0x03d44c4127bd2ebf0d7c4216c072f217248f931e';
  const altanaWallet =
    process.env.NEXT_PUBLIC_ALTANA_WALLET_ADDRESS ||
    '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
  const agentId = process.env.NEXT_PUBLIC_ERC8004_AGENT_ID || '10199';

  return (
    <div className="min-h-screen bg-[#fafaf7] text-[var(--ink)]">
      <TopNav />

      <main>
        {/* HERO — Airy Warm Paper + Floating Sculptural Cards */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="lg:col-span-6">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                Payments for shops, suppliers &amp; AI agents
              </p>

              <h1 className="mt-4 font-display text-[48px] font-extrabold leading-[1.03] tracking-[-0.04em] text-[var(--ink)] sm:text-[68px]">
                Naira and USD₮, both ways.
              </h1>

              <p className="mt-6 max-w-md text-[16px] leading-[1.6] text-[var(--muted)]">
                Accept Nigerian bank transfers, Celo <strong className="text-[var(--ink)]">cNGN</strong>{' '}
                &amp; <strong className="text-[var(--ink)]">USD₮</strong>, and AI agent{' '}
                <strong className="text-[var(--ink)]">x402</strong> checkouts. Hold USD₮ in a
                non-custodial Altana wallet and pay verified suppliers safely.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <StartTillFXButton label="Start with TillFX" variant="emerald" />
                <a
                  href="#business"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--brand)]"
                >
                  See how it works <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Right Floating Layered Cards Composition */}
            <div className="relative mx-auto w-full max-w-[520px] py-4 lg:col-span-6">
              {/* Soft Ambient Radial Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-full bg-gradient-to-tr from-[#d9efe5] via-[#f4eee4] to-transparent opacity-80 blur-3xl"
              />

              <div className="relative min-h-[370px] sm:min-h-[410px]">
                {/* Back-Left Treasury Card */}
                <div className="tillfx-float absolute left-2 top-0 w-[235px] -rotate-3 rounded-[22px] border border-[var(--border)] bg-white/95 p-5 shadow-[0_18px_45px_rgba(17,21,20,0.06)] backdrop-blur sm:left-6 sm:w-[260px]">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Your Altana Treasury
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-extrabold text-[var(--ink)]">
                    USD₮
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    Non-custodial on Celo 42220
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                    Cap enforced · $25/wk
                  </div>
                </div>

                {/* Right Mini Supplier Payout Card */}
                <div className="tillfx-float-delayed absolute right-0 top-12 w-[170px] rotate-3 rounded-[20px] border border-[var(--border)] bg-white/95 p-4 shadow-[0_16px_40px_rgba(17,21,20,0.06)] sm:right-2 sm:w-[190px]">
                  <div className="flex items-center justify-between">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                      <Check className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[10px] text-[var(--muted)]">Textile FX</span>
                  </div>
                  <p className="tnum mt-3 font-display text-xl font-extrabold text-[var(--ink)]">
                    ₦25,000
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">Paid in cNGN</p>
                  <p className="mt-2 font-mono text-[10px] font-semibold text-[var(--brand)]">
                    Verified supplier ✓
                  </p>
                </div>

                {/* Floating Alert Pill (Scam Blocked) */}
                <div className="absolute left-0 top-[148px] z-20 inline-flex items-center gap-2 rounded-full border border-[#f4d4d4] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] shadow-[0_12px_30px_rgba(17,21,20,0.08)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--danger)]" />
                  Scam invoice stopped
                </div>

                {/* Center-Front Main Bank Transfer Card */}
                <div className="absolute bottom-8 left-4 right-4 z-10 rounded-[24px] border border-[var(--border)] bg-white p-5 shadow-[0_24px_60px_rgba(17,21,20,0.09)] sm:left-10 sm:right-10 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[var(--panel)] px-2.5 py-1">
                      <span className="grid h-4 w-4 place-items-center rounded bg-[var(--ink)] font-mono text-[8px] font-bold text-[var(--mint)]">
                        TF
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--ink)]">
                        TillFX Checkout
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--muted)]">
                      Switch celo:usdt
                    </span>
                  </div>

                  <p className="mt-4 text-xs text-[var(--muted)]">Paid by bank transfer</p>
                  <p className="tnum mt-0.5 font-display text-3xl font-extrabold tracking-tight text-[var(--ink)]">
                    ₦25,000<span className="text-xl text-[var(--muted)]">.00</span>
                  </p>

                  <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--brand)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                      Settled as USD₮ on Celo
                    </span>
                    <span className="font-mono text-[11px] text-[var(--muted)]">ERC-8021</span>
                  </div>
                </div>

                {/* Bottom-Right Emerald Pill */}
                <div className="absolute bottom-0 right-2 z-20 inline-flex items-center gap-2 rounded-2xl bg-[var(--brand)] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
                  <span className="h-2 w-2 rounded-full bg-[var(--mint)]" />
                  Shops, Suppliers, Agents. One till.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CONTINUOUS FEATURE TICKER MARQUEE */}
        <section className="border-y border-[var(--border)] bg-white py-4">
          <div className="tillfx-marquee">
            <div className="tillfx-marquee-track">
              {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="inline-flex items-center gap-2.5 whitespace-nowrap text-[13px] font-medium text-[var(--ink)]/85"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-[var(--brand)] px-2 py-0.5 font-mono text-[9px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 01 / YOUR BUSINESS. MORE POSSIBILITIES. (Pastel Mint + Warm Sand Bento) */}
        <section id="business" className="mx-auto max-w-6xl px-5 py-20 sm:px-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            01 / Made for real commerce
          </p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-[46px]">
            Your till. More possibilities.
            <span className="block text-[var(--brand)]">For shops, suppliers &amp; agents.</span>
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--muted)]">
            Collect Naira or stablecoins. Protect your treasury in USD₮. Let your AI agent settle
            verified supplier bills without ever trusting raw invoice text.
          </p>

          {/* 2 Large Pastel Bento Panels */}
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            {/* Soft Mint Panel */}
            <div className="flex flex-col justify-between rounded-[32px] bg-[var(--mint-panel)] p-7 sm:p-9">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                  01 / Agent Payments
                </p>
                <h3 className="mt-2 font-display text-3xl font-extrabold leading-[1.1] tracking-[-0.025em] text-[var(--ink)]">
                  Software meets
                  <br />
                  the real world.
                </h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
                  External AI agents pay any TillFX order over HTTP 402 via Celo&apos;s hosted
                  facilitator — settling <strong className="text-[var(--ink)]">cNGN</strong>{' '}
                  (Permit2) or <strong className="text-[var(--ink)]">USD₮</strong> (EIP-3009).
                </p>
                <Link
                  href="/proof"
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:text-[var(--brand-hover)]"
                >
                  Inspect live x402 &amp; proof <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Clean Stacked Flow Graphic */}
              <div className="mt-8 space-y-2.5">
                <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--mint-panel)] text-[var(--brand)]">
                      <Bot className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--ink)]">AI Agent</p>
                      <p className="text-xs text-[var(--muted)]">Pays cNGN or USD₮ over HTTP 402</p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[var(--brand)]">
                    x402 v2
                  </span>
                </div>

                <div className="flex justify-center">
                  <span className="rounded-full bg-[var(--brand)] px-3 py-1 font-mono text-[10px] font-bold text-white">
                    api.x402.celo.org
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--panel)] text-[var(--ink)]">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--ink)]">Altana Smart Treasury</p>
                      <p className="text-xs text-[var(--muted)]">
                        Non-custodial settlement on Celo Mainnet
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                    ERC-8021
                  </span>
                </div>
              </div>
            </div>

            {/* Warm Sand Panel */}
            <div className="flex flex-col justify-between rounded-[32px] bg-[var(--sand-panel)] p-7 sm:p-9">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                  02 / For Your Business
                </p>
                <h3 className="mt-2 font-display text-3xl font-extrabold leading-[1.1] tracking-[-0.025em] text-[var(--ink)]">
                  Your shop.
                  <br />
                  Your way to get paid.
                </h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
                  One checkout modal for Nigerian bank transfers, Celo wallets, or in-person counter
                  QR scans — wired in 2 lines of HTML.
                </p>
                <Link
                  href="/demo-shop"
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:text-[var(--brand-hover)]"
                >
                  Explore demo shop <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Floating White Invoice Preview */}
              <div className="mt-8 rounded-[22px] border border-black/5 bg-white p-5 shadow-[0_18px_40px_rgba(17,21,20,0.07)]">
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span className="font-mono uppercase tracking-wider">Lagos Craft Roasters</span>
                  <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                    Payment received ✓
                  </span>
                </div>
                <p className="tnum mt-3 font-display text-3xl font-extrabold text-[var(--ink)]">
                  ₦15,000
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-[var(--panel)] px-3 py-1.5 font-medium text-[var(--ink)]">
                    Bank transfer (Switch)
                  </span>
                  <span className="rounded-lg bg-[var(--panel)] px-3 py-1.5 font-medium text-[var(--ink)]">
                    cNGN / USD₮
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Compact Sculptural Capability Cards */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--danger)]">
                <ShieldAlert className="h-4 w-4" /> 0x9999… blocked
              </div>
              <h4 className="mt-5 font-display text-lg font-bold text-[var(--ink)]">
                5-Layer Scam Guard
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Zero wallet tools in the LLM. Prompt injections fail deterministically.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
              <div className="inline-flex items-center gap-1.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--brand-soft)] font-display text-sm font-bold text-[var(--brand)]">
                  $
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--panel)] font-display text-sm font-bold text-[var(--ink)]">
                  ₦
                </span>
              </div>
              <h4 className="mt-5 font-display text-lg font-bold text-[var(--ink)]">
                Live Textile FX
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Keyless RFQ market-maker swaps between USD₮ and cNGN on Celo.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-soft)] px-3 py-2 text-xs font-semibold text-[var(--brand)]">
                <KeyRound className="h-4 w-4" /> $25/wk · 1-tx revoke
              </div>
              <h4 className="mt-5 font-display text-lg font-bold text-[var(--ink)]">
                Altana Session Keys
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Weekly spend caps, contract allowlist, and instant on-chain revoke.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--sand-panel)] px-3 py-2 text-xs font-semibold text-[var(--ink)]">
                <Building2 className="h-4 w-4 text-[var(--brand)]" /> 367 NG banks
              </div>
              <h4 className="mt-5 font-display text-lg font-bold text-[var(--ink)]">
                Direct Bank Cash-Out
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Verify NUBAN live and withdraw USD₮ straight to Nigerian banks.
              </p>
            </div>
          </div>
        </section>

        {/* 02 / OPEN FOR BUSINESS — Warm Sand Full-Width Spotlight */}
        <section className="mx-auto max-w-6xl px-5 py-6 sm:px-6">
          <div className="grid items-center gap-10 rounded-[32px] bg-[var(--sand-panel)] p-7 sm:p-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                02 / Open for Business
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-5xl">
                A payment link.
                <br />
                An open door.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--muted)]">
                From your first counter customer to an online storefront or AI buyer. Generate a
                hosted link, ring up a QR till, or drop 2 lines of <code className="font-mono text-[var(--ink)]">checkout.js</code>.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-[var(--ink)]">
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-[var(--brand)]" />
                  On-chain Confirmation of Payee via TillFXRegistry
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-[var(--brand)]" />
                  Nigerian bank transfers settling live into celo:usdt
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-[var(--brand)]" />
                  Celo wallets auto-tagged with ERC-8021 attribution
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/demo-shop"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--brand)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  Explore the demo checkout <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/till"
                  className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[var(--brand)]"
                >
                  <QrCode className="h-4 w-4 text-[var(--brand)]" /> Open QR Till
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="mx-auto max-w-sm rounded-[26px] border border-black/5 bg-white p-6 shadow-[0_24px_60px_rgba(17,21,20,0.1)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[var(--ink)]">Lagos Craft Roasters</p>
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      Verified payee · 0xc2eC…4C1d
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--brand)]">
                    Celo 42220
                  </span>
                </div>

                <p className="tnum mt-5 font-display text-4xl font-extrabold text-[var(--ink)]">
                  ₦15,000<span className="text-2xl text-[var(--muted)]">.00</span>
                </p>
                <p className="tnum mt-1 font-mono text-xs text-[var(--brand)]">
                  ≈ 10.34 USD₮ at live Textile FX quote
                </p>

                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)]/50 px-3.5 py-3 font-semibold text-[var(--ink)]">
                    <span>Nigerian bank transfer</span>
                    <span className="font-mono text-[10px] text-[var(--brand)]">Switch NGN</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-3 font-medium text-[var(--muted)]">
                    <span>Pay with Celo wallet (cNGN / USD₮)</span>
                    <span className="font-mono text-[10px]">ERC-8021</span>
                  </div>
                </div>

                <Link
                  href="/demo-shop"
                  className="mt-5 block w-full rounded-full bg-[var(--ink)] py-3 text-center text-sm font-semibold text-white hover:bg-[var(--brand)]"
                >
                  Try the live checkout →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 03 / BUILT FOR THE AGENT ECONOMY — Developer Terminal Spotlight */}
        <section id="agents" className="mx-auto max-w-6xl px-5 py-20 sm:px-6">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                03 / Built for the Agent Economy
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-5xl">
                Build the agent.
                <br />
                Connect the payment.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
                Autonomous AI buyers pay any TillFX order over HTTP 402, while your own supplier
                bill-pay agent converts USD₮ → cNGN on Textile FX inside strict Altana guardrails.
              </p>

              <div className="mt-6 flex flex-wrap gap-2 font-mono text-[11px] font-semibold">
                {['x402', 'HTTP 402', 'ERC-8004', 'ERC-8021', 'Altana'].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 text-[var(--ink)]"
                  >
                    {chip}
                  </span>
                ))}
              </div>

              <div className="mt-7 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-6 text-xs">
                <div>
                  <p className="font-semibold text-[var(--ink)]">Zero LLM wallet tools</p>
                  <p className="mt-1 text-[var(--muted)]">
                    Untrusted invoice text never touches signing code.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[var(--ink)]">Guardrails on-chain</p>
                  <p className="mt-1 text-[var(--muted)]">
                    Locked payees + Altana weekly caps + 1-tx revoke.
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <Link
                  href="/proof"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--ink)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand)]"
                >
                  Inspect on-chain architecture <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <HomeCodeCard />
            </div>
          </div>
        </section>

        {/* 04 / REAL PAYMENTS, OPEN RECORDS — Live Proof Cards */}
        <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                04 / Real Mainnet, Open Records
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)] sm:text-4xl">
                Don&apos;t take our word.
                <br />
                Follow the receipt.
              </h2>
            </div>
            <Link
              href="/proof"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              See all payment records <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            <a
              href={`https://8004scan.io/agent/42220/${agentId}`}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between font-mono text-xs text-[var(--muted)]">
                  <span>01</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--brand)]" />
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-[var(--ink)]">
                  ERC-8004 Agent #{agentId} registered on Celo
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  Identity verified on 8004scan.io with ERC-8021 tag{' '}
                  <code className="font-mono text-[var(--ink)]">celo_5fd48c169d70</code>.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-xs font-medium text-[var(--brand)]">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                Recorded on Celo Mainnet
              </div>
            </a>

            <a
              href={celoscanAddressUrl(registry)}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between font-mono text-xs text-[var(--muted)]">
                  <span>02</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--brand)]" />
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-[var(--ink)]">
                  TillFXRegistry deployed on Celo Mainnet
                </h3>
                <p className="mt-2 font-mono text-xs text-[var(--muted)]">
                  {registry.slice(0, 12)}…{registry.slice(-8)} · Confirmation of Payee locked
                  on-chain.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-xs font-medium text-[var(--brand)]">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                Recorded on Celo Mainnet
              </div>
            </a>

            <a
              href={`https://explorer.altana.network/account/${altanaWallet}`}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between font-mono text-xs text-[var(--muted)]">
                  <span>03</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--brand)]" />
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-[var(--ink)]">
                  Altana EIP-7702 Smart Wallet provisioned
                </h3>
                <p className="mt-2 font-mono text-xs text-[var(--muted)]">
                  {altanaWallet.slice(0, 12)}…{altanaWallet.slice(-8)} · Scoped session keys ready.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-xs font-medium text-[var(--brand)]">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                Provisioned on Celo Mainnet
              </div>
            </a>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                A little more clarity
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)] sm:text-4xl">
                A few things worth knowing.
              </h2>
              <p className="mt-3 text-sm text-[var(--muted)]">
                Business money is personal. You should know exactly how every layer works.
              </p>
            </div>

            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] lg:col-span-8">
              {FAQS.map((item) => (
                <details key={item.q} className="tillfx-faq group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                    <span>{item.q}</span>
                    <Plus className="faq-plus h-5 w-5 shrink-0 text-[var(--muted)] transition-transform duration-200" />
                  </summary>
                  <p className="mt-3 pr-8 text-sm leading-relaxed text-[var(--muted)]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* SOFT MINT CLOSING BANNER (matching Video 1 closing warmth) */}
        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-[32px] bg-[var(--mint-panel)] px-8 py-14 sm:px-14 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 font-display text-[120px] font-extrabold tracking-tighter text-[var(--brand)]/10 lg:block"
            >
              ₦ ↔ $
            </div>
            <div className="relative flex flex-wrap items-center justify-between gap-8">
              <div className="max-w-lg">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--brand)]">
                  Your money moves where business goes
                </p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)] sm:text-5xl">
                  Make business money <span className="text-[var(--brand)]">move.</span>
                </h2>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  Across Naira, cNGN, and USD₮. Across shops, suppliers, and AI agents.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <StartTillFXButton label="Get started with TillFX" variant="emerald" />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* CLEAN FOOTER */}
      <footer className="border-t border-[var(--border)] bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 text-xs text-[var(--muted)] sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo />
            <span>·</span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" />
              Celo Mainnet (42220) · ERC-8021: celo_5fd48c169d70
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link href="/demo-shop" className="hover:text-[var(--ink)]">
              Demo shop
            </Link>
            <Link href="/till" className="hover:text-[var(--ink)]">
              QR Till
            </Link>
            <Link href="/proof" className="hover:text-[var(--ink)]">
              Proof of payment
            </Link>
            <a
              href={celoscanTxUrl('0x258a7dea8150e9498da19a9f54cf16e5d7018edbda2330ce4d110f433bb5689e')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--brand)]"
            >
              <Lock className="h-3 w-3" /> Registry Tx
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
