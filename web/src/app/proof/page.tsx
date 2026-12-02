import { ExternalLink } from 'lucide-react';
import { TopNav } from '@/components/nav';
import { WorkspaceShell } from '@/components/workspace-shell';
import { getCurrentMerchant } from '@/lib/auth';
import {
  CELO_TOKENS,
  celoscanAddressUrl,
  celoscanTxUrl,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';
import { getAgentAddress, getRegistryAddress } from '@/lib/registry-client';
import { mergeCanonicalProofs, readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function ProofPage() {
  const merchant = await getCurrentMerchant();
  const db = readStore();
  const proofs = mergeCanonicalProofs(db.proofs);
  const tag = process.env.CELO_ATTRIBUTION_TAG ?? 'celo_5fd48c169d70';
  const agentAddress =
    getAgentAddress() ?? '0xc2eC7f941DA344A70203Efd433185A92641E4C1d';
  const registryAddress =
    getRegistryAddress() ?? '0x03d44c4127bd2ebf0d7c4216c072f217248f931e';
  const erc8004AgentId = process.env.ERC8004_AGENT_ID ?? '10199';

  const content = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
            On-chain proofs
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6d7774]">
            Celo Mainnet contracts and transactions tagged{' '}
            <code className="font-mono font-semibold text-[var(--ink)]">{tag}</code>.
          </p>
        </div>
        <span className="rounded-full bg-[#e7f5ee] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--brand)]">
          Celo 42220
        </span>
      </div>

      {/* Live Contract & Agent Addresses */}
      <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
        <h2 className="text-[15px] font-semibold text-[var(--ink)]">Deployed contracts &amp; identity</h2>
        <div className="mt-4 divide-y divide-[#f0f2f1] text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">Altana Smart Wallet</span>
            <a
              href={celoscanAddressUrl(agentAddress)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
            >
              {agentAddress.slice(0, 10)}…{agentAddress.slice(-8)} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">ERC-8004 Agent Identity</span>
            <a
              href={`https://8004scan.io/agent/42220/${erc8004AgentId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--brand)] hover:underline"
            >
              Agent #{erc8004AgentId} on 8004scan.io <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">TillFXRegistry</span>
            <a
              href={celoscanAddressUrl(registryAddress)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
            >
              {registryAddress.slice(0, 10)}…{registryAddress.slice(-8)} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">Textile LimitOrderReactor</span>
            <a
              href={celoscanAddressUrl(TEXTILE_LIMIT_ORDER_REACTOR)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--ink)] hover:text-[var(--brand)]"
            >
              {TEXTILE_LIMIT_ORDER_REACTOR.slice(0, 10)}…{TEXTILE_LIMIT_ORDER_REACTOR.slice(-8)}{' '}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">USDT / cNGN Tokens</span>
            <span className="font-mono text-[#525c59]">
              {CELO_TOKENS.USDT.address.slice(0, 8)}… · {CELO_TOKENS.CNGN.address.slice(0, 8)}…
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-[#6d7774]">ERC-8004 Registry</span>
            <span className="font-mono text-[#525c59]">
              {ERC8004_IDENTITY_REGISTRY.slice(0, 10)}…{ERC8004_IDENTITY_REGISTRY.slice(-8)}
            </span>
          </div>
        </div>
      </section>

      {/* Recorded Mainnet Transactions */}
      <section className="rounded-[20px] border border-[#ebebea] bg-white p-6 shadow-[0_2px_14px_rgba(17,21,20,0.03)]">
        <h2 className="text-[15px] font-semibold text-[var(--ink)]">
          Recorded mainnet transactions ({proofs.length})
        </h2>
        {proofs.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-[#f8f9f8] px-5 py-7 text-center text-xs text-[#737e7a]">
            No mainnet transactions recorded yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#f0f2f1]">
            {proofs.map((proof) => (
              <a
                key={proof.id}
                href={celoscanTxUrl(proof.txHash)}
                target="_blank"
                rel="noreferrer"
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs transition-colors hover:bg-[#fafbfa]"
              >
                <div>
                  <p className="font-semibold text-[var(--ink)]">{proof.label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#737e7a]">{proof.kind}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--brand)]">
                  {proof.txHash.slice(0, 10)}…{proof.txHash.slice(-6)}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  // Stay inside the persistent workspace sidebar when signed in; show clean public nav for guests
  if (merchant) {
    return (
      <WorkspaceShell activeNav="proof" merchant={merchant}>
        {content}
      </WorkspaceShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f7f6]">
      <TopNav />
      <main className="mx-auto max-w-[780px] px-4 py-10 sm:px-6">{content}</main>
    </div>
  );
}
