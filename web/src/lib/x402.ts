import { HTTPFacilitatorClient } from '@x402/core/server';
import type { Address } from 'viem';
import { CELO_CAIP2, CELO_TOKENS } from './celo';

export const CELO_X402_MAINNET_URL = 'https://api.x402.celo.org';

/**
 * Authoritative Celo Mainnet x402 token configs from https://x402.celo.org/skill.md.
 * - USDT uses EIP-3009 with EIP-712 domain name "Tether USD", version "1".
 * - cNGN uses Permit2 with assetTransferMethod: "permit2", domain name "cNGN", version "1".
 * - USDC uses EIP-3009 with domain name "USDC", version "2".
 */
export const X402_CELO_ASSETS = {
  CNGN: {
    asset: CELO_TOKENS.CNGN.address,
    decimals: 6,
    extra: {
      name: 'cNGN',
      version: '1',
      assetTransferMethod: 'permit2',
    },
  },
  USDT: {
    asset: CELO_TOKENS.USDT.address,
    decimals: 6,
    extra: {
      name: 'Tether USD',
      version: '1',
    },
  },
  USDC: {
    asset: CELO_TOKENS.USDC.address,
    decimals: 6,
    extra: {
      name: 'USDC',
      version: '2',
    },
  },
} as const;

export interface X402PaymentRequirement {
  scheme: 'exact';
  network: typeof CELO_CAIP2;
  amount: string;
  asset: Address;
  payTo: Address;
  maxTimeoutSeconds: number;
  extra: Record<string, unknown>;
}

export interface X402PaymentRequiredBody {
  x402Version: 2;
  error: string;
  resource: {
    url: string;
    description: string;
    mimeType: string;
  };
  accepts: X402PaymentRequirement[];
}

export function buildOrderX402Challenge(params: {
  resourceUrl: string;
  description: string;
  payTo: Address;
  amountCngnMinor: string;
  amountUsdtMinor: string;
}): X402PaymentRequiredBody {
  return {
    x402Version: 2,
    error: 'Payment required via Celo x402 (cNGN Permit2 or USD₮ EIP-3009 on eip155:42220)',
    resource: {
      url: params.resourceUrl,
      description: params.description,
      mimeType: 'application/json',
    },
    accepts: [
      {
        scheme: 'exact',
        network: CELO_CAIP2,
        amount: params.amountUsdtMinor,
        asset: X402_CELO_ASSETS.USDT.asset,
        payTo: params.payTo,
        maxTimeoutSeconds: 300,
        extra: { ...X402_CELO_ASSETS.USDT.extra },
      },
      {
        scheme: 'exact',
        network: CELO_CAIP2,
        amount: params.amountCngnMinor,
        asset: X402_CELO_ASSETS.CNGN.asset,
        payTo: params.payTo,
        maxTimeoutSeconds: 300,
        extra: { ...X402_CELO_ASSETS.CNGN.extra },
      },
    ],
  };
}

export function encodeX402Header(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64');
}

export function decodeX402Header<T = Record<string, unknown>>(header: string): T | null {
  try {
    const trimmed = header.trim();
    const jsonText = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    return JSON.parse(jsonText) as T;
  } catch {
    return null;
  }
}

export function createCeloX402Facilitator(apiKey = process.env.X402_API_KEY?.trim()) {
  const url = process.env.X402_FACILITATOR_URL?.trim() || CELO_X402_MAINNET_URL;
  return new HTTPFacilitatorClient({
    url,
    ...(apiKey
      ? {
          createAuthHeaders: async () => {
            const headers = { 'X-API-Key': apiKey };
            return { verify: headers, settle: headers, supported: headers };
          },
        }
      : {}),
  });
}

/**
 * Matches an incoming x402 payment payload against our accepted Celo cNGN / USD₮ requirements,
 * then verifies and settles via https://api.x402.celo.org.
 */
export async function verifyAndSettleOrderX402(params: {
  paymentHeader: string;
  challenge: X402PaymentRequiredBody;
}) {
  const payload = decodeX402Header<Record<string, unknown>>(params.paymentHeader);
  if (!payload) {
    return { ok: false as const, status: 400, reason: 'Malformed x402 payment header' };
  }

  const accepted = payload.accepted as Partial<X402PaymentRequirement> | undefined;
  const matchedRequirement =
    params.challenge.accepts.find(
      (req) =>
        accepted?.asset &&
        req.asset.toLowerCase() === accepted.asset.toLowerCase() &&
        req.network === accepted.network,
    ) ?? params.challenge.accepts[0];

  const facilitator = createCeloX402Facilitator();
  const verifyRes = await facilitator.verify(payload as never, matchedRequirement as never);
  if (!verifyRes.isValid) {
    return {
      ok: false as const,
      status: 402,
      reason: verifyRes.invalidReason ?? 'x402 payment signature verification failed',
    };
  }

  const settleRes = await facilitator.settle(payload as never, matchedRequirement as never);
  if (!settleRes.success) {
    return {
      ok: false as const,
      status: 402,
      reason: settleRes.errorReason ?? 'x402 facilitator settlement failed',
    };
  }

  return {
    ok: true as const,
    requirement: matchedRequirement,
    settlement: settleRes,
  };
}
