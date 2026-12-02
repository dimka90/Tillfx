import { describe, expect, it } from 'vitest';
import { CELO_CAIP2, CELO_TOKENS } from './celo';
import { buildOrderX402Challenge, decodeX402Header, encodeX402Header } from './x402';

describe('Celo hosted x402 v2 challenge builder', () => {
  it('builds dual cNGN (Permit2) and USDT (EIP-3009) requirements on eip155:42220', () => {
    const payTo = '0xc2eC7f941DA344A70203Efd433185A92641E4C1d' as const;
    const challenge = buildOrderX402Challenge({
      resourceUrl: 'https://tillfx.app/api/x402/pay/ord_123',
      description: 'Lagos Roast Coffee — Espresso Pack',
      payTo,
      amountCngnMinor: '1500000000',
      amountUsdtMinor: '1035000',
    });

    expect(challenge.x402Version).toBe(2);
    expect(challenge.accepts).toHaveLength(2);

    const usdt = challenge.accepts[0];
    expect(usdt.network).toBe(CELO_CAIP2);
    expect(usdt.asset).toBe(CELO_TOKENS.USDT.address);
    expect(usdt.extra).toEqual({
      name: 'Tether USD',
      version: '1',
    });

    const cngn = challenge.accepts[1];
    expect(cngn.network).toBe(CELO_CAIP2);
    expect(cngn.asset).toBe(CELO_TOKENS.CNGN.address);
    expect(cngn.extra).toEqual({
      name: 'cNGN',
      version: '1',
      assetTransferMethod: 'permit2',
    });

    const encoded = encodeX402Header(challenge);
    const decoded = decodeX402Header<typeof challenge>(encoded);
    expect(decoded?.accepts[0].payTo).toBe(payTo);
  });
});
