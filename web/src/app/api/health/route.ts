import { NextResponse } from 'next/server';
import {
  CELO_CAIP2,
  CELO_CHAIN_ID,
  CELO_TOKENS,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: 'TillFX',
    network: CELO_CAIP2,
    chainId: CELO_CHAIN_ID,
    attributionTagConfigured: Boolean(process.env.CELO_ATTRIBUTION_TAG),
    registryAddress: process.env.TILLFX_REGISTRY_ADDRESS || null,
    altanaWalletAddress: process.env.ALTANA_WALLET_ADDRESS || null,
    erc8004AgentId: process.env.ERC8004_AGENT_ID || null,
    contracts: {
      usdt: CELO_TOKENS.USDT.address,
      cngn: CELO_TOKENS.CNGN.address,
      textileReactor: TEXTILE_LIMIT_ORDER_REACTOR,
      erc8004IdentityRegistry: ERC8004_IDENTITY_REGISTRY,
    },
  });
}
