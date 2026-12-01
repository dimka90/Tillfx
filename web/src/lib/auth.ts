import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import type { Address } from 'viem';
import { mutateStore, readStore, type MerchantRecord } from './store';

export const SESSION_COOKIE_NAME = 'tillfx_merchant_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface PublicMerchant {
  id: string;
  email: string;
  businessName: string;
  walletAddress: Address | null;
  createdAt: string;
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  // Derive deterministic local signing secret without exposing raw keys
  const seed = process.env.AGENT_PRIVATE_KEY?.trim() || 'tillfx-local-dev-session-secret';
  return createHmac('sha256', 'tillfx-session-key-v1').update(seed).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function signSessionToken(merchantId: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const exp = nowSec + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ sub: merchantId, exp }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  nowSec = Math.floor(Date.now() / 1000),
): { merchantId: string; exp: number } | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || typeof parsed.exp !== 'number' || parsed.exp <= nowSec) {
      return null;
    }
    return { merchantId: parsed.sub, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function toPublicMerchant(m: MerchantRecord): PublicMerchant {
  return {
    id: m.id,
    email: m.email,
    businessName: m.businessName,
    walletAddress: m.walletAddress,
    createdAt: m.createdAt,
  };
}

export function findMerchantByEmail(email: string, filePath?: string): MerchantRecord | null {
  const normalized = email.trim().toLowerCase();
  const db = readStore(filePath);
  return db.merchants.find((m) => m.email.toLowerCase() === normalized) ?? null;
}

export function findMerchantByWallet(walletAddress: Address, filePath?: string): MerchantRecord | null {
  const normalized = walletAddress.toLowerCase();
  const db = readStore(filePath);
  return db.merchants.find((m) => m.walletAddress?.toLowerCase() === normalized) ?? null;
}

export function findMerchantById(id: string, filePath?: string): MerchantRecord | null {
  const db = readStore(filePath);
  return db.merchants.find((m) => m.id === id) ?? null;
}

export function registerMerchant(
  input: {
    email: string;
    businessName: string;
    password?: string;
    walletAddress?: Address | null;
  },
  filePath?: string,
): MerchantRecord {
  const normalizedEmail = input.email.trim().toLowerCase();
  return mutateStore((db) => {
    const exists = db.merchants.find((m) => m.email.toLowerCase() === normalizedEmail);
    if (exists) {
      throw new Error('An account with this email already exists. Try signing in instead.');
    }
    const merchant: MerchantRecord = {
      id: `mrc_${randomBytes(6).toString('hex')}`,
      email: normalizedEmail,
      businessName: input.businessName.trim(),
      passwordHash: input.password ? hashPassword(input.password) : null,
      walletAddress: input.walletAddress ?? null,
      createdAt: new Date().toISOString(),
    };
    db.merchants.unshift(merchant);
    return merchant;
  }, filePath);
}

export function deriveDisplayNameFromEmail(email: string): string {
  const local = email.trim().split('@')[0] || 'TillFX User';
  const words = local
    .replace(/[._+-]+/g, ' ')
    .replace(/\d+$/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TillFX Workspace';
  return words
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function findOrCreatePasswordlessMerchant(
  email: string,
  filePath?: string,
): { merchant: MerchantRecord; isNew: boolean } {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = findMerchantByEmail(normalizedEmail, filePath);
  if (existing) {
    return { merchant: existing, isNew: false };
  }
  const created = registerMerchant(
    {
      email: normalizedEmail,
      businessName: deriveDisplayNameFromEmail(normalizedEmail),
      walletAddress: null,
    },
    filePath,
  );
  return { merchant: created, isNew: true };
}

export async function setMerchantSessionCookie(merchantId: string): Promise<void> {
  const token = signSessionToken(merchantId);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearMerchantSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getCurrentMerchant(): Promise<PublicMerchant | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  const verified = verifySessionToken(token);
  if (!verified) return null;
  const merchant = findMerchantById(verified.merchantId);
  return merchant ? toPublicMerchant(merchant) : null;
}
