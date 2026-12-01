import {
  CELO_TOKENS,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';

export default function HomePage() {
  const tag = process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG ?? 'celo_5fd48c169d70';
  const registry = process.env.NEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS;
  const altanaWallet = process.env.NEXT_PUBLIC_ALTANA_WALLET_ADDRESS;
  const agentId = process.env.NEXT_PUBLIC_ERC8004_AGENT_ID;

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-6 py-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--accent)] font-bold text-black">
            TF
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">TillFX</h1>
            <p className="text-xs text-[var(--muted)]">Celo Mainnet (eip155:42220) · ERC-8021 Tagged</p>
          </div>
        </div>
        <span className="rounded-full border border-[var(--accent)]/40 bg-[var(--accent-dim)] px-3 py-1 font-mono text-xs text-[var(--accent)]">
          tag: {tag}
        </span>
      </header>

      <section className="space-y-4">
        <h2 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight">
          Embeddable local-currency checkout + scam-proof AI supplier-pay agent on Celo Mainnet.
        </h2>
        <p className="max-w-2xl text-base text-[var(--muted)]">
          Accept Nigerian bank transfers (Switch <code className="text-white">celo:usdt</code>), Celo wallets (<code className="text-white">cNGN</code> / <code className="text-white">USD₮</code>), and AI agent <code className="text-white">x402.celo.org</code> checkouts into a non-custodial Altana USD₮ treasury — and pay local supplier bills safely in <code className="text-white">cNGN</code> via Textile FX.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">1. Money In</p>
          <h3 className="mt-1 text-lg font-semibold">Unified Business Checkout</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            In-person QR till, hosted pay links, 2-line <code className="text-white">checkout.js</code> embed, and native <code className="text-white">x402.celo.org</code> endpoints settling in <code className="text-white">cNGN</code> &amp; <code className="text-white">USD₮</code>.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--warn)]">2. On-Chain Guardrails</p>
          <h3 className="mt-1 text-lg font-semibold">5-Layer Bill Defense</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Untrusted-text bill parsing, prompt-injection detection, on-chain Confirmation of Payee (<code className="text-white">TillFXRegistry</code>), and Altana session keys with spend caps &amp; 1-tx revoke.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">3. Local Settlement</p>
          <h3 className="mt-1 text-lg font-semibold">Textile FX + Switch</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Every <code className="text-white">USD₮ ↔ cNGN</code> conversion clears on Textile FX with ERC-8021 attribution, delivering <code className="text-white">cNGN</code> to verified supplier wallets or NGN to Nigerian banks.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--muted)]">
          Celo Mainnet Deployment Status
        </h3>
        <dl className="mt-4 grid gap-3 font-mono text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[var(--muted)]">USD₮ / cNGN</dt>
            <dd className="truncate text-white">
              {CELO_TOKENS.USDT.address} / {CELO_TOKENS.CNGN.address}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Textile LimitOrderReactor</dt>
            <dd className="truncate text-white">{TEXTILE_LIMIT_ORDER_REACTOR}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">ERC-8004 Identity Registry</dt>
            <dd className="truncate text-white">{ERC8004_IDENTITY_REGISTRY}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">TillFXRegistry (Confirmation of Payee)</dt>
            <dd className="truncate text-[var(--accent)]">{registry || 'Ready to deploy (scripts/deploy-registry.ts)'}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Altana Smart Agentic Wallet</dt>
            <dd className="truncate text-[var(--accent)]">{altanaWallet || 'Ready to initialize (scripts/init-altana-wallet.ts)'}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">ERC-8004 Agent ID</dt>
            <dd className="truncate text-[var(--accent)]">{agentId ? `#${agentId}` : 'Ready to register (scripts/register-erc8004.ts)'}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
