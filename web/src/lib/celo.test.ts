import { fromDataSuffix } from '@celo/attribution-tags';
import { describe, expect, it } from 'vitest';
import {
  appendAttributionTag,
  formatMinorUnits,
  idHash,
  requireAttributionTag,
} from './celo';

describe('Celo ERC-8021 attribution & formatting helpers', () => {
  const tag = 'celo_5fd48c169d70';

  it('validates Loops House attribution tags and rejects empty or malformed tags', () => {
    expect(requireAttributionTag(tag)).toBe(tag);
    expect(() => requireAttributionTag('')).toThrow(/CELO_ATTRIBUTION_TAG/);
    expect(() => requireAttributionTag('not-a-tag')).toThrow(/CELO_ATTRIBUTION_TAG/);
  });

  it('appends ERC-8021 suffix cleanly and avoids double-tagging', () => {
    const rawCalldata = '0xa9059cbb0000000000000000000000001111111111111111111111111111111111111111' as const;
    const tagged = appendAttributionTag(rawCalldata, tag);
    expect(tagged.startsWith(rawCalldata)).toBe(true);
    expect(tagged.length).toBeGreaterThan(rawCalldata.length);

    const decoded = fromDataSuffix(tagged);
    expect(decoded?.codes).toContain(tag);

    // Calling again should be idempotent (never double-tag)
    const taggedTwice = appendAttributionTag(tagged, tag);
    expect(taggedTwice).toBe(tagged);
  });

  it('formats 6-decimal minor units and hashes slugs deterministically', () => {
    expect(formatMinorUnits(1_500_000_000n, 6)).toBe('1500');
    expect(formatMinorUnits(1_034_385n, 6)).toBe('1.034385');
    expect(formatMinorUnits(0n, 6)).toBe('0');
    expect(idHash('Lagos-Roast')).toBe(idHash('  lagos-roast '));
  });
});
