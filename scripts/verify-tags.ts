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
import { readStore } from '../web/src/lib/store';

/**
 * Audits Celo Mainnet transactions to verify every single one carries our ERC-8021 tag.
 * Usage:
 *   pnpm verify:tags                  (audits all recorded proofs + ERC-8004 registration tx)
 *   pnpm verify:tags 0xabc... 0xdef... (audits explicit tx hashes)
 */
async function main() {
  const expectedTag = requireAttributionTag();
  const publicClient = createCeloPublicClient();

  const cliHashes = process.argv.slice(2).filter((a) => /^0x[0-9a-fA-F]{64}$/.test(a)) as Hex[];
  const storePath = resolveEnvPath(import.meta.dirname, '../web/.data/tillfx-store.json');
  const storeProofs = existsSync(storePath) ? readStore(storePath).proofs : [];

  const hashes = new Set<Hex>([
    ...cliHashes,
    ...storeProofs.map((p) => p.txHash),
    // Known live ERC-8004 registration tx for Agent #10199
    '0x2bf89adce47d6739908b0fe7597a47215f1fd4498a9b3f50fc586904d21ac7ac',
    // Known live TillFXRegistry (Confirmation of Payee) deployment tx
    '0x258a7dea8150e9498da19a9f54cf16e5d7018edbda2330ce4d110f433bb5689e',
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
