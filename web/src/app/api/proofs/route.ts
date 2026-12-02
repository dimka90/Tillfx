import { NextResponse } from 'next/server';
import {
  CELO_CAIP2,
  CELO_CHAIN_ID,
  CELO_TOKENS,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';
import { getAgentAddress, getRegistryAddress, getWalletBalances } from '@/lib/registry-client';
import { mergeCanonicalProofs, readStore } from '@/lib/store';

export async function GET() {
  const db = readStore();
  const proofs = mergeCanonicalProofs(db.proofs);
  const agentAddress = getAgentAddress();
  const balances = agentAddress
    ? await getWalletBalances(agentAddress).catch(() => null)
    : null;

  return NextResponse.json({
    network: CELO_CAIP2,
    chainId: CELO_CHAIN_ID,
    attributionTag: process.env.CELO_ATTRIBUTION_TAG ?? 'celo_5fd48c169d70',
    agentAddress,
    registryAddress: getRegistryAddress(),
    erc8004AgentId: process.env.ERC8004_AGENT_ID || '10199',
    erc8004Registry: ERC8004_IDENTITY_REGISTRY,
    textileReactor: TEXTILE_LIMIT_ORDER_REACTOR,
    tokens: CELO_TOKENS,
    balances,
    proofs,
  });
}
