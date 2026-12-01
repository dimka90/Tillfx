import { existsSync } from 'node:fs';
import { resolve as resolveEnvPath } from 'node:path';
const _rootEnv = resolveEnvPath(import.meta.dirname, '../.env');
if (existsSync(_rootEnv)) process.loadEnvFile(_rootEnv);

import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';

/**
 * Standalone external AI agent paying a TillFX checkout over Celo's hosted x402 facilitator.
 * Usage:
 *   BUYER_PRIVATE_KEY=0x... pnpm --filter tillfx-web exec tsx ../scripts/demo-x402-buyer.ts <x402-url>
 */
async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error('Usage: tsx scripts/demo-x402-buyer.ts http://localhost:3000/api/x402/pay/<orderId>');
    process.exit(1);
  }

  const pk = (process.env.BUYER_PRIVATE_KEY || process.env.AGENT_PRIVATE_KEY) as Hex | undefined;
  if (!pk || !pk.startsWith('0x')) {
    throw new Error('Set BUYER_PRIVATE_KEY (or AGENT_PRIVATE_KEY) in environment.');
  }

  const account = privateKeyToAccount(pk);
  const client = new x402Client().register('eip155:42220', new ExactEvmScheme(account));
  const fetchWithPay = wrapFetchWithPayment(fetch, client);

  console.log(`AI Agent Buyer (${account.address}) paying TillFX x402 endpoint: ${url}`);
  const res = await fetchWithPay(url);
  const body = await res.text();
  console.log(`HTTP ${res.status}`);
  console.log(body);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
