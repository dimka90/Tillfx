import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeftRight,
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
import { HeroConstellation } from '@/components/hero-constellation';
import { HeroFeatureMarquee } from '@/components/hero-feature-marquee';
import { HomeCodeCard } from '@/components/home-code-card';
import { StartTillFXButton } from '@/components/home-cta-buttons';
import { TopNav } from '@/components/nav';
import { getCurrentMerchant } from '@/lib/auth';
import { celoscanAddressUrl, celoscanTxUrl } from '@/lib/celo';

export const dynamic = 'force-dynamic';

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

export default async function HomePage() {
  const merchant = await getCurrentMerchant();
  if (merchant) {
    redirect('/dashboard');
  }

  const registry =
    process.env.NEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS ||
    '0x03d44c4127bd2ebf0d7c4216c072f217248f931e';
  const altanaWallet =
    process.env.NEXT_PUBLIC_ALTANA_WALLET_ADDRESS ||
    '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
  const agentId = process.env.NEXT_PUBLIC_ERC8004_AGENT_ID || '10199';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#fafaf7] text-[var(--ink)]">
      <TopNav />

      <main>
        {/* FIRST VIEWPORT FOLD — Airy Hero + Live Animated Constellation + Bottom-Anchored Feature Carousel */}
        <section className="flex min-h-[calc(100svh-86px)] flex-col justify-between pb-2">
          <div className="mx-auto flex w-full max-w-[1260px] flex-1 items-center px-5 py-6 sm:px-8 lg:px-10 lg:py-4">
            <div className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-8">
              {/* Left Copy */}
              <div className="lg:col-span-5">
                <p className="inline-flex items-center gap-2.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)] sm:gap-3 sm:text-[10.5px] sm:tracking-[0.14em]">
                  <span className="h-px w-4 shrink-0 bg-[var(--muted)]/55 sm:w-5" aria-hidden="true" />
                  Payments for shops, suppliers &amp; AI agents
                </p>

                <h1 className="mt-4 font-display text-[48px] font-bold leading-[1.0] tracking-[-0.04em] text-[var(--ink)] sm:text-[62px] lg:text-[70px]">
                  Naira and
                  <br />
                  stablecoins,
                  <br />
                  <span className="relative inline-block">
                    <span className="relative z-10">both ways.</span>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 left-0 right-0 z-0 h-2.5 -rotate-[0.7deg] rounded-full bg-[#bce8d8]/85 sm:h-3"
                    />
                  </span>
                </h1>

                <p className="mt-6 max-w-[430px] text-[15.5px] leading-[1.68] text-[var(--muted)] sm:text-[16px]">
                  Accept Nigerian bank transfers. Collect cNGN &amp; USDT on Celo. Hold funds in
                  your Altana treasury and let AI agents pay verified bills safely.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-6">
                  <StartTillFXButton label="Start with TillFX" variant="emerald" />
                  <a
                    href="#business"
                    className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ink)] transition-colors hover:text-[var(--brand)]"
                  >
                    See how it works <ArrowDown className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {/* Right Live-Animated Orbital Card Constellation */}
              <div className="lg:col-span-7">
                <HeroConstellation />
              </div>
            </div>
          </div>

          {/* Bottom-Anchored Feature Carousel with Rounded Icon Chips + Pause Control */}
          <HeroFeatureMarquee />
        </section>

        {/* 01 / YOUR BUSINESS. MORE POSSIBILITIES. (Balanced Pastel Mint + Warm Sand Bento) */}
        <section id="business" className="mx-auto max-w-[1260px] px-5 py-20 sm:px-8 lg:px-10">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            01 / Made for real commerce
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-[var(--ink)] sm:text-[48px]">
            Your till. More possibilities.
            <span className="block text-[var(--brand)]">For shops, suppliers &amp; agents.</span>
          </h2>
          <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-[var(--muted)]">
            Collect Naira or stablecoins. Protect your treasury in USDT. Let your AI agent settle
            verified supplier bills without ever trusting raw invoice text.
          </p>

          {/* 2 Balanced Pastel Bento Panels */}
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {/* Soft Mint Panel */}
            <div className="flex flex-col justify-between rounded-[28px] border border-[#dcece4] bg-[var(--mint-panel)] p-8 sm:p-10">
              <div>
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
                  01 / Agent Payments
                </p>
                <h3 className="mt-2.5 font-display text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--ink)] sm:text-[34px]">
                  Software meets
                  <br />
                  the real world.
                </h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-[var(--muted)]">
                  External AI agents pay any TillFX order over HTTP 402 via Celo&apos;s hosted
                  facilitator — settling <strong className="font-semibold text-[var(--ink)]">cNGN</strong>{' '}
                  (Permit2) or <strong className="font-semibold text-[var(--ink)]">USDT</strong> (EIP-3009).
                </p>
                <Link
                  href="/proof"
                  className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand)] transition-colors hover:text-[var(--brand-hover)]"
                >
                  Inspect live x402 &amp; proof <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Connected Vertical Pipeline Graphic */}
              <div className="mt-8">
                <div className="flex items-center justify-between rounded-2xl border border-black/5 bg-white px-5 py-4 shadow-[0_8px_24px_rgba(17,21,20,0.04)]">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--mint-panel)] text-[var(--brand)]">
                      <Bot className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--ink)]">AI Agent</p>
                      <p className="text-[12.5px] text-[var(--muted)]">
                        Pays cNGN or USDT over HTTP 402
                      </p>
                    </div>
                  </div>
                  <span className="rounded-md bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[var(--brand)]">
                    x402 v2
                  </span>
                </div>

                {/* Vertical Connector Rail */}
                <div className="flex flex-col items-center">
                  <span className="h-3.5 w-px bg-[var(--brand)]/30" aria-hidden="true" />
                  <span className="rounded-full bg-[var(--brand)] px-3.5 py-1 font-mono text-[10.5px] font-semibold text-white shadow-xs">
                    api.x402.celo.org
                  </span>
                  <span className="h-3.5 w-px bg-[var(--brand)]/30" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-black/5 bg-white px-5 py-4 shadow-[0_8px_24px_rgba(17,21,20,0.04)]">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--panel)] text-[var(--ink)]">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--ink)]">
                        Altana Smart Treasury
                      </p>
                      <p className="text-[12.5px] text-[var(--muted)]">
                        Non-custodial settlement on Celo Mainnet
                      </p>
                    </div>
                  </div>
                  <span className="rounded-md bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[var(--brand)]">
                    ERC-8021
                  </span>
                </div>
              </div>
            </div>

            {/* Warm Sand Panel */}
            <div className="flex flex-col justify-between rounded-[28px] border border-[#e9e0d2] bg-[var(--sand-panel)] p-8 sm:p-10">
              <div>
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                  02 / For Your Business
                </p>
                <h3 className="mt-2.5 font-display text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--ink)] sm:text-[34px]">
                  Your shop.
                  <br />
                  Your way to get paid.
                </h3>
                <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-[var(--muted)]">
                  One checkout modal for Nigerian bank transfers, Celo wallets, or in-person counter
                  QR scans — wired in 2 lines of HTML.
                </p>
                <Link
                  href="/demo-shop"
                  className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand)] transition-colors hover:text-[var(--brand-hover)]"
                >
                  Explore demo shop <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Balanced White Checkout Receipt Preview (matches left card visual height) */}
              <div className="mt-8 rounded-[22px] border border-black/5 bg-white p-5 shadow-[0_14px_34px_rgba(17,21,20,0.06)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Lagos Craft Roasters
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]">
                    <Check className="h-3 w-3" strokeWidth={2.6} /> Payment received
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="tnum font-display text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)]">
                    ₦15,000<span className="text-lg text-[var(--muted)]/60">.00</span>
                  </p>
                  <span className="tnum font-mono text-[11.5px] font-medium text-[var(--brand)]">
                    ≈ 10.34 USDT
                  </span>
                </div>

                <div className="mt-4 grid gap-2 border-t border-[var(--border)] pt-3.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--brand)]/35 bg-[var(--brand-soft)]/50 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[var(--ink)]">Bank transfer</span>
                    <span className="font-mono text-[10px] font-semibold text-[var(--brand)]">
                      Switch
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-[var(--ink)]">Celo wallet</span>
                    <span className="font-mono text-[10px] text-[var(--muted)]">cNGN / USDT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Unified Sculptural Capability Cards (Consistent Architecture) */}
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]/40">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--danger-soft)] text-[var(--danger)]">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--danger)]">
                  0x9999 blocked
                </span>
              </div>
              <h4 className="mt-5 font-display text-[17px] font-bold text-[var(--ink)]">
                5-Layer Scam Guard
              </h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
                Zero wallet tools in the LLM. Prompt injections fail deterministically.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]/40">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <ArrowLeftRight className="h-5 w-5" />
                </span>
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  USDT ↔ cNGN
                </span>
              </div>
              <h4 className="mt-5 font-display text-[17px] font-bold text-[var(--ink)]">
                Live Textile FX
              </h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
                Keyless RFQ market-maker swaps between USDT and cNGN on Celo.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]/40">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <KeyRound className="h-5 w-5" />
                </span>
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  $25/wk cap
                </span>
              </div>
              <h4 className="mt-5 font-display text-[17px] font-bold text-[var(--ink)]">
                Altana Session Keys
              </h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
                Weekly spend caps, contract allowlist, and instant 1-tx revoke.
              </p>
            </div>

            <div className="rounded-[24px] border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--brand)]/40">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--sand-panel)] text-[var(--brand)]">
                  <Building2 className="h-5 w-5" />
                </span>
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  367 NG banks
                </span>
              </div>
              <h4 className="mt-5 font-display text-[17px] font-bold text-[var(--ink)]">
                Direct Bank Cash-Out
              </h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
                Verify NUBAN live and withdraw USDT straight to Nigerian banks.
              </p>
            </div>
          </div>
        </section>

        {/* 02 / OPEN FOR BUSINESS — Warm Sand Full-Width Spotlight */}
        <section className="mx-auto max-w-[1260px] px-5 py-6 sm:px-8 lg:px-10">
          <div className="grid items-center gap-10 rounded-[32px] bg-[var(--sand-panel)] p-8 sm:p-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                02 / Open for Business
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-[var(--ink)] sm:text-[52px]">
                A payment link.
                <br />
                An open door.
              </h2>
              <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[var(--muted)]">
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
                  ≈ 10.34 USDT at live Textile FX quote
                </p>

                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)]/50 px-3.5 py-3 font-semibold text-[var(--ink)]">
                    <span>Nigerian bank transfer</span>
                    <span className="font-mono text-[10px] text-[var(--brand)]">Switch NGN</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-3 font-medium text-[var(--muted)]">
                    <span>Pay with Celo wallet (cNGN / USDT)</span>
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
        <section id="agents" className="mx-auto max-w-[1260px] px-5 py-24 sm:px-8 lg:px-10">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                03 / Built for the Agent Economy
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-[var(--ink)] sm:text-[52px]">
                Build the agent.
                <br />
                Connect the payment.
              </h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-[var(--muted)]">
                Autonomous AI buyers pay any TillFX order over HTTP 402, while your own supplier
                bill-pay agent converts USDT → cNGN on Textile FX inside strict Altana guardrails.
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
        <section className="mx-auto max-w-[1260px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                04 / Real Mainnet, Open Records
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.035em] text-[var(--ink)] sm:text-[44px]">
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
        <section className="mx-auto max-w-[1260px] px-5 py-24 sm:px-8 lg:px-10">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                A little more clarity
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.035em] text-[var(--ink)] sm:text-[42px]">
                A few things worth knowing.
              </h2>
              <p className="mt-3 text-[15px] text-[var(--muted)]">
                Business money is personal. You should know exactly how every layer works.
              </p>
            </div>

            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] lg:col-span-8">
              {FAQS.map((item) => (
                <details key={item.q} className="tillfx-faq group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                    <span>{item.q}</span>
                    <Plus className="faq-plus h-5 w-5 shrink-0 text-[var(--muted)] transition-transform duration-200" />
                  </summary>
                  <p className="mt-3 pr-8 text-[15px] leading-relaxed text-[var(--muted)]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* SOFT MINT CLOSING BANNER */}
        <section className="mx-auto max-w-[1260px] px-5 pb-24 sm:px-8 lg:px-10">
          <div className="relative overflow-hidden rounded-[32px] bg-[var(--mint-panel)] px-8 py-14 sm:px-14 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 font-display text-[120px] font-bold tracking-tighter text-[var(--brand)]/10 lg:block"
            >
              ₦ ↔ $
            </div>
            <div className="relative flex flex-wrap items-center justify-between gap-8">
              <div className="max-w-lg">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--brand)]">
                  Your money moves where business goes
                </p>
                <h2 className="mt-3 font-display text-4xl font-bold tracking-[-0.035em] text-[var(--ink)] sm:text-[52px]">
                  Make business money <span className="text-[var(--brand)]">move.</span>
                </h2>
                <p className="mt-3 text-[15.5px] text-[var(--muted)]">
                  Across Naira, cNGN, and USDT. Across shops, suppliers, and AI agents.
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
        <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-6 px-5 text-[13px] text-[var(--muted)] sm:px-8 lg:px-10">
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
