import { ExternalLink, ShieldCheck } from 'lucide-react';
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
  const agentAddress =
    getAgentAddress() ?? '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
  const registryAddress =
    getRegistryAddress() ?? '0x03d44c4127bd2ebf0d7c4216c072f217248f931e';
  const erc8004AgentId = process.env.ERC8004_AGENT_ID ?? '10199';

  return (
    <div className="min-h-screen bg-[var(--app-bg)]">
      <TopNav />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-5 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--brand)]">
              Verifiable Celo Mainnet Activity
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
              On-Chain Judge Verification
            </h1>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              Every Celo Mainnet transaction below carries ERC-8021 attribution tag{' '}
              <code className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 font-mono font-semibold text-[var(--brand)]">
                {tag}
              </code>
              .
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--forest)] px-4 py-2 font-mono text-xs font-semibold text-[var(--mint)]">
            <ShieldCheck className="h-3.5 w-3.5" /> Celo Mainnet (42220)
          </span>
        </div>

        <section className="grid gap-4 rounded-[28px] border border-[var(--border)] bg-white p-6 font-mono text-xs sm:grid-cols-2">
          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">Agent / Altana Smart Wallet</p>
            <a
              href={celoscanAddressUrl(agentAddress)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 break-all font-semibold text-[var(--brand)] hover:underline"
            >
              {agentAddress} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">ERC-8004 Agent Identity</p>
            <a
              href={`https://8004scan.io/agent/42220/${erc8004AgentId}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand)] hover:underline"
            >
              Agent #{erc8004AgentId} on 8004scan.io <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">TillFXRegistry (Confirmation of Payee)</p>
            <a
              href={celoscanAddressUrl(registryAddress)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 break-all font-semibold text-[var(--brand)] hover:underline"
            >
              {registryAddress} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">Textile LimitOrderReactor</p>
            <a
              href={celoscanAddressUrl(TEXTILE_LIMIT_ORDER_REACTOR)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 break-all font-semibold text-[var(--ink)] hover:text-[var(--brand)] hover:underline"
            >
              {TEXTILE_LIMIT_ORDER_REACTOR} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">USD₮ (Celo Mainnet · 6 dec)</p>
            <p className="mt-1 truncate text-[var(--ink)]">{CELO_TOKENS.USDT.address}</p>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4">
            <p className="text-[var(--muted)]">cNGN (Celo Mainnet · 6 dec)</p>
            <p className="mt-1 truncate text-[var(--ink)]">{CELO_TOKENS.CNGN.address}</p>
          </div>

          <div className="rounded-2xl bg-[var(--panel)] p-4 sm:col-span-2">
            <p className="text-[var(--muted)]">ERC-8004 Identity Registry</p>
            <p className="mt-1 truncate text-[var(--ink)]">{ERC8004_IDENTITY_REGISTRY}</p>
          </div>
        </section>

        <section className="rounded-[28px] border border-[var(--border)] bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Recorded Tagged Mainnet Transactions ({db.proofs.length})
          </h2>
          {db.proofs.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">
              No mainnet transactions recorded yet. Register a shop, grant an Altana session, or
              settle a Textile FX swap to see live Celoscan links here.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--border)]">
              {db.proofs.map((proof) => (
                <div
                  key={proof.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
                >
                  <div>
                    <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--brand)]">
                      {proof.kind}
                    </span>
                    <p className="mt-1.5 font-medium text-[var(--ink)]">{proof.label}</p>
                  </div>
                  <a
                    href={celoscanTxUrl(proof.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--brand)] hover:underline"
                  >
                    {proof.txHash.slice(0, 12)}…{proof.txHash.slice(-8)}
                    <ExternalLink className="h-3 w-3" />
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
