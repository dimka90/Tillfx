import { describe, expect, it } from 'vitest';
import { buildTillFXAgentPermissions } from './altana';
import { CELO_TOKENS, PERMIT2_ADDRESS, TEXTILE_LIMIT_ORDER_REACTOR } from './celo';

describe('Altana Smart Agentic Wallet policy builder', () => {
  it('enforces spend caps and strictly forbids raw USDT transfers', () => {
    const registry = '0x1234567890123456789012345678901234567890' as const;
    const perms = buildTillFXAgentPermissions({
      weeklyUsdtCapMinor: 50_000_000n,
      weeklyCngnCapMinor: 75_000_000_000n,
      registryAddress: registry,
    });

    const targets = perms.calls ?? [];
    expect(targets.some((c) => 'to' in c && c.to === TEXTILE_LIMIT_ORDER_REACTOR)).toBe(true);
    expect(targets.some((c) => 'to' in c && c.to === PERMIT2_ADDRESS)).toBe(true);
    expect(targets.some((c) => 'to' in c && c.to === registry)).toBe(true);

    // Crucial guardrail: USDT transfer(address,uint256) is NOT permitted for the agent session key
    const hasRawUsdtTransfer = targets.some(
      (c) =>
        'to' in c &&
        c.to === CELO_TOKENS.USDT.address &&
        'signature' in c &&
        c.signature === 'transfer(address,uint256)',
    );
    expect(hasRawUsdtTransfer).toBe(false);

    expect(perms.spend).toEqual([
      { token: CELO_TOKENS.USDT.address, limit: 50_000_000n, period: 'week' },
      { token: CELO_TOKENS.CNGN.address, limit: 75_000_000_000n, period: 'week' },
    ]);
  });
});
