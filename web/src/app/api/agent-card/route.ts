import { NextResponse } from 'next/server';
import {
  CELO_CAIP2,
  CELO_TOKENS,
  ERC8004_IDENTITY_REGISTRY,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from '@/lib/celo';

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  const agentId = process.env.ERC8004_AGENT_ID;

  return NextResponse.json({
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: 'TillFX Agent',
    description:
      'Scam-proof multi-currency business checkout, USD₮ treasury, and Textile FX (USD₮ <-> cNGN) supplier bill-pay agent on Celo Mainnet.',
    services: [
      { name: 'web', endpoint: baseUrl },
      { name: 'x402', endpoint: `${baseUrl}/api/x402` },
      { name: 'health', endpoint: `${baseUrl}/api/health` },
    ],
    capabilities: {
      corridors: ['USDT/cNGN'],
      network: CELO_CAIP2,
      tokens: [CELO_TOKENS.USDT.address, CELO_TOKENS.CNGN.address],
      textileReactor: TEXTILE_LIMIT_ORDER_REACTOR,
      guardrails: [
        'ERC-8004 agent identity',
        'Untrusted-text supplier bill parser (no send tool)',
        'Deterministic prompt-injection & anomaly filter',
        'On-chain Confirmation of Payee (TillFXRegistry)',
        'Altana Smart Agentic Wallet session key (spend cap + allowlist + expiry)',
      ],
    },
    registrations: agentId
      ? [
          {
            agentId: Number(agentId),
            agentRegistry: `${CELO_CAIP2}:${ERC8004_IDENTITY_REGISTRY}`,
          },
        ]
      : [],
  });
}
