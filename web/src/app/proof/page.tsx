import { TopNav } from '@/components/nav';
import {
  CELO_TOKENS,
  celoscanAddressUrl,
  celoscanTxUrl,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';
import { getAgentAddress, getRegistryAddress } from '@/lib/registry-client';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default function ProofPage() {
  const db = readStore();
  const tag = process.env.CELO_ATTRIBUTION_TAG ?? 'celo_5fd48c169d70';
  const agentAddress = getAgentAddress();
  const registryAddress = getRegistryAddress();
  const erc8004AgentId = process.env.ERC8004_AGENT_ID;

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">On-Chain Judge Verification</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Every Celo Mainnet transaction below carries ERC-8021 attribution tag{' '}
            <code className="text-[var(--accent)]">{tag}</code>.
          </p>
        </div>

        <section className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 font-mono text-xs sm:grid-cols-2">
          <div>
            <p className="text-[var(--muted)]">Agent / Altana Smart Wallet</p>
            {agentAddress ? (
              <a
                href={celoscanAddressUrl(agentAddress)}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                {agentAddress}
              </a>
            ) : (
              <p className="text-white/60">Not configured yet</p>
            )}
          </div>
          <div>
            <p className="text-[var(--muted)]">ERC-8004 Agent Identity</p>
            {erc8004AgentId ? (
              <a
                href={`https://8004scan.io/agent/42220/${erc8004AgentId}`}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                Agent #{erc8004AgentId} on 8004scan.io
              </a>
            ) : (
              <p className="text-white/60">Pending registration ({ERC8004_IDENTITY_REGISTRY})</p>
            )}
          </div>
          <div>
            <p className="text-[var(--muted)]">TillFXRegistry (Confirmation of Payee)</p>
            {registryAddress ? (
              <a
                href={celoscanAddressUrl(registryAddress)}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                {registryAddress}
              </a>
            ) : (
              <p className="text-white/60">Pending deployment</p>
            )}
          </div>
          <div>
            <p className="text-[var(--muted)]">Textile LimitOrderReactor</p>
            <a
              href={celoscanAddressUrl(TEXTILE_LIMIT_ORDER_REACTOR)}
              target="_blank"
              rel="noreferrer"
              className="text-white hover:underline"
            >
              {TEXTILE_LIMIT_ORDER_REACTOR}
            </a>
          </div>
          <div>
            <p className="text-[var(--muted)]">USD₮ (Celo Mainnet)</p>
            <p className="truncate text-white">{CELO_TOKENS.USDT.address}</p>
          </div>
          <div>
            <p className="text-[var(--muted)]">cNGN (Celo Mainnet)</p>
            <p className="truncate text-white">{CELO_TOKENS.CNGN.address}</p>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-base font-semibold">
            Recorded Tagged Mainnet Transactions ({db.proofs.length})
          </h2>
          {db.proofs.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">
              No mainnet transactions recorded yet. Once your wallet is funded and you register a shop, grant an Altana session, or settle a Textile FX swap, every tagged Celoscan link appears here automatically.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {db.proofs.map((proof) => (
                <div
                  key={proof.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-xs"
                >
                  <div>
                    <span className="rounded bg-[var(--accent-dim)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent)]">
                      {proof.kind}
                    </span>
                    <p className="mt-1 font-medium text-white">{proof.label}</p>
                  </div>
                  <a
                    href={celoscanTxUrl(proof.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[var(--accent)] hover:underline"
                  >
                    {proof.txHash.slice(0, 12)}…{proof.txHash.slice(-8)} ↗
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
