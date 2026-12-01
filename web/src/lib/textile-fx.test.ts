import { fromDataSuffix } from '@celo/attribution-tags';
import { privateKeyToAccount } from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import { CELO_TOKENS, TEXTILE_LIMIT_ORDER_REACTOR } from './celo';
import {
  buildTaggedTextileSwapTx,
  computeNgnPerUsdt,
  rayToDecimalRate,
  signTakerControlProof,
} from './textile-fx';

describe('Textile FX v2 client helpers', () => {
  it('converts RAY rates and computes NGN/USDT accurately', () => {
    const decimal = rayToDecimalRate('689727917534571601247671', 6);
    expect(decimal).toBeCloseTo(0.000689, 5);

    const ngnPerUsdt = computeNgnPerUsdt({
      sellToken: CELO_TOKENS.CNGN.address,
      sellAmount: '1500000000',
      buyAmount: '1034385',
    });
    expect(ngnPerUsdt).toBeGreaterThan(1400);
    expect(ngnPerUsdt).toBeLessThan(1500);
  });

  it('signs EIP-712 TakerControl proof for keyless firm RFQ requests', async () => {
    const testAccount = privateKeyToAccount(
      '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
    );
    const proof = await signTakerControlProof(testAccount);
    expect(proof.nonce).toMatch(/^0x[0-9a-f]{64}$/);
    expect(proof.signature).toMatch(/^0x[0-9a-f]{130}$/);
    expect(proof.issuedAt).toBeGreaterThan(1_700_000_000_000);
  });

  it('appends ERC-8021 attribution tag to Textile FX swap calldata', () => {
    const tx = buildTaggedTextileSwapTx(
      {
        id: 'rfq_123',
        status: 'quoted',
        transactions: {
          swap: {
            to: TEXTILE_LIMIT_ORDER_REACTOR,
            data: '0x123456780000000000000000000000000000000000000000000000000000000000000001',
            value: '0',
          },
        },
      },
      'celo_5fd48c169d70',
    );

    expect(tx.to).toBe(TEXTILE_LIMIT_ORDER_REACTOR);
    const decoded = fromDataSuffix(tx.data);
    expect(decoded?.codes).toContain('celo_5fd48c169d70');
  });
});
