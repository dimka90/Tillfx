import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deriveDisplayNameFromEmail,
  findMerchantByEmail,
  findOrCreatePasswordlessMerchant,
  hashPassword,
  registerMerchant,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth';

describe('merchant auth helpers', () => {
  it('hashes and verifies passwords with per-user salts', () => {
    const h1 = hashPassword('lagos-coffee-2026');
    const h2 = hashPassword('lagos-coffee-2026');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('lagos-coffee-2026', h1)).toBe(true);
    expect(verifyPassword('wrong-pass', h1)).toBe(false);
  });

  it('signs and verifies session tokens and rejects tampering or expiry', () => {
    const token = signSessionToken('mrc_abc123', 1_000_000);
    expect(verifySessionToken(token, 1_000_010)).toEqual({
      merchantId: 'mrc_abc123',
      exp: 1_000_000 + 60 * 60 * 24 * 7,
    });
    expect(verifySessionToken(`${token}tampered`, 1_000_010)).toBeNull();
    expect(verifySessionToken(token, 2_000_000)).toBeNull();
  });

  it('registers a merchant and prevents duplicate emails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tillfx-auth-'));
    const file = join(dir, 'store.json');
    try {
      const m = registerMerchant(
        {
          email: 'owner@lagosroast.ng',
          businessName: 'Lagos Craft Roasters',
          password: 'secure-password-1',
        },
        file,
      );
      expect(findMerchantByEmail('OWNER@lagosroast.ng', file)?.id).toBe(m.id);
      expect(() =>
        registerMerchant(
          {
            email: 'owner@lagosroast.ng',
            businessName: 'Duplicate Shop',
            password: 'secure-password-2',
          },
          file,
        ),
      ).toThrow(/already exists/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('creates or signs in passwordless email users without requiring password or business name', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tillfx-pwless-'));
    const file = join(dir, 'store.json');
    try {
      expect(deriveDisplayNameFromEmail('ada.okafor99@gmail.com')).toBe('Ada Okafor');

      const first = findOrCreatePasswordlessMerchant('Ada.Okafor@gmail.com', file);
      expect(first.isNew).toBe(true);
      expect(first.merchant.passwordHash).toBeNull();
      expect(first.merchant.businessName).toBe('Ada Okafor');

      const second = findOrCreatePasswordlessMerchant('ada.okafor@gmail.com', file);
      expect(second.isNew).toBe(false);
      expect(second.merchant.id).toBe(first.merchant.id);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
