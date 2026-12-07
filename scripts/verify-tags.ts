import { existsSync } from 'node:fs';
import { resolve as resolveEnvPath } from 'node:path';
const _rootEnv = resolveEnvPath(import.meta.dirname, '../.env');
if (existsSync(_rootEnv)) process.loadEnvFile(_rootEnv);

import type { Hex } from 'viem';
import {
  celoscanTxUrl,
  createCeloPublicClient,
  requireAttributionTag,
  verifyTransactionTag,
} from '../web/src/lib/celo';
import { CANONICAL_MAINNET_PROOFS, readStore, type ProofRecord } from '../web/src/lib/store';

/**
 * Third-party / protocol-relayed proof kinds whose outer tx is broadcast by an external
 * relayer or bundler (Celo x402 facilitator, Switch bank hot wallet, Altana EntryPoint)
 * rather than our direct EOA calldata.
 */
const EXTERNAL_RELAY_KINDS = new Set<ProofRecord['kind']>([
  'x402_checkout',
  'switch_ramp',
  'altana_grant',
  'altana_revoke',
]);

/**
 * Audits Celo Mainnet transactions to verify every direct TillFX transaction carries our ERC-8021 tag.
 * Works zero-config on a fresh clone (defaults to TillFX's canonical tag `celo_5fd48c169d70`).
 * Usage:
 *   pnpm verify:tags                  (audits all 8 canonical direct Celo Mainnet proofs + any new local proofs)
 *   pnpm verify:tags 0xabc... 0xdef... (audits explicit tx hashes)
 */
async function main() {
  const expectedTag = requireAttributionTag(
    process.env.CELO_ATTRIBUTION_TAG ??
      process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG ??
      'celo_5fd48c169d70',
  );
  const publicClient = createCeloPublicClient();

  const cliHashes = process.argv.slice(2).filter((a) => /^0x[0-9a-fA-F]{64}$/.test(a)) as Hex[];
  const storePath = resolveEnvPath(import.meta.dirname, '../web/.data/tillfx-store.json');
  const storeProofs = existsSync(storePath) ? readStore(storePath).proofs : [];

  const directCanonicalProofs = CANONICAL_MAINNET_PROOFS.filter(
    (p) => !EXTERNAL_RELAY_KINDS.has(p.kind),
  );
  const directLocalProofs = storeProofs.filter((p) => !EXTERNAL_RELAY_KINDS.has(p.kind));

  const hashes =
    cliHashes.length > 0
      ? new Set<Hex>(cliHashes)
      : new Set<Hex>([
          ...directCanonicalProofs.map((p) => p.txHash),
          ...directLocalProofs.map((p) => p.txHash),
        ]);

  let passed = 0;
  let failed = 0;

  console.log(`Auditing ${hashes.size} Celo Mainnet tx(s) for ERC-8021 tag "${expectedTag}"...\n`);

  for (const hash of hashes) {
    const result = await verifyTransactionTag(hash, publicClient).catch(() => null);
    const codes = result?.codes ?? [];
    const ok = codes.includes(expectedTag);
    if (ok) {
      passed++;
      console.log(`✓ PASS  ${hash}`);
      console.log(`        tags: [${codes.join(', ')}]`);
      console.log(`        ${celoscanTxUrl(hash)}`);
    } else {
      failed++;
      console.error(`✗ FAIL  ${hash} — expected "${expectedTag}", got [${codes.join(', ')}]`);
    }
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
