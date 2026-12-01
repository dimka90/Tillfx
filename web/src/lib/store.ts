import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { SerializedSession } from '@altananetwork/sdk';
import type { Address, Hex } from 'viem';
import { idHash } from './celo';

export interface MerchantRecord {
  id: string;
  email: string;
  businessName: string;
  passwordHash: string | null;
  walletAddress: Address | null;
  createdAt: string;
}

export interface ShopRecord {
  id: string;
  merchantId?: string | null;
  slug: string;
  shopIdHash: Hex;
  name: string;
  ownerAddress: Address;
  payoutAddress: Address;
  treasuryWallet: Address;
  agentWallet: Address;
  settlementCurrency: 'USDT' | 'CNGN';
  paused: boolean;
  registryTxHash: Hex | null;
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  shopId: string;
  slug: string;
  supplierIdHash: Hex;
  name: string;
  payoutAddress: Address;
  /** Max amount in 6-decimal cNGN minor units the AI agent may auto-pay without asking owner. */
  maxAutoPayCngnMinor: string;
  active: boolean;
  billToken: string;
  registryTxHash: Hex | null;
  createdAt: string;
}

export interface AltanaSessionRecord {
  id: string;
  shopId: string;
  walletAddress: Address;
  keyId: Hex | null;
  keyHash: Hex | null;
  status: 'active' | 'revoked' | 'expired' | 'simulated';
  weeklyUsdtCapMinor: string;
  weeklyCngnCapMinor: string;
  expiry: number;
  allowlist: string[];
  grantTxHash: Hex | null;
  revokeTxHash: Hex | null;
  serializedSession: SerializedSession | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface OrderRecord {
  id: string;
  shopId: string;
  reference: string;
  description: string;
  amountNgnMinor: string;
  amountUsdtMinor: string;
  paymentMethod: 'cngn_wallet' | 'usdt_wallet' | 'x402' | 'switch_bank';
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed';
  payerAddress: Address | null;
  txHash: Hex | null;
  fxTxHash: Hex | null;
  switchReference: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface BillDecisionStep {
  layer: number;
  name: string;
  passed: boolean;
  detail: string;
}

export interface BillRecord {
  id: string;
  shopId: string;
  supplierId: string;
  supplierName: string;
  rawText: string;
  parsedAmountCngnMinor: string | null;
  parsedDescription: string | null;
  claimedPayoutAddress: string | null;
  lockedPayoutAddress: Address;
  verdict: 'auto_approved' | 'needs_owner_approval' | 'blocked_scam';
  riskFlags: string[];
  steps: BillDecisionStep[];
  status: 'pending_review' | 'awaiting_owner' | 'paid' | 'blocked' | 'failed';
  usdtSpentMinor: string | null;
  cngnPaidMinor: string | null;
  fxTxHash: Hex | null;
  payoutTxHash: Hex | null;
  registryTxHash: Hex | null;
  createdAt: string;
  paidAt: string | null;
}

export interface ProofRecord {
  id: string;
  kind:
    | 'registry_deploy'
    | 'erc8004_register'
    | 'shop_register'
    | 'supplier_register'
    | 'altana_grant'
    | 'altana_revoke'
    | 'textile_swap'
    | 'cngn_payout'
    | 'x402_checkout'
    | 'switch_ramp';
  label: string;
  txHash: Hex;
  attributionTag: string;
  recipient?: Address | null;
  amountLabel?: string | null;
  createdAt: string;
}

export interface TillFXDatabase {
  merchants: MerchantRecord[];
  shops: ShopRecord[];
  suppliers: SupplierRecord[];
  sessions: AltanaSessionRecord[];
  orders: OrderRecord[];
  bills: BillRecord[];
  proofs: ProofRecord[];
}

const EMPTY_DB: TillFXDatabase = {
  merchants: [],
  shops: [],
  suppliers: [],
  sessions: [],
  orders: [],
  bills: [],
  proofs: [],
};

export function getStorePath(override?: string): string {
  if (override) return override;
  if (process.env.TILLFX_DATA_FILE) return resolve(process.env.TILLFX_DATA_FILE);
  return resolve(process.cwd(), '.data/tillfx-store.json');
}

export function readStore(filePath?: string): TillFXDatabase {
  const path = getStorePath(filePath);
  try {
    const raw = readFileSync(/*turbopackIgnore: true*/ path, 'utf8');
    const parsed = JSON.parse(raw) as Partial<TillFXDatabase>;
    return {
      merchants: parsed.merchants ?? [],
      shops: parsed.shops ?? [],
      suppliers: parsed.suppliers ?? [],
      sessions: parsed.sessions ?? [],
      orders: parsed.orders ?? [],
      bills: parsed.bills ?? [],
      proofs: parsed.proofs ?? [],
    };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

export function writeStore(db: TillFXDatabase, filePath?: string): void {
  const path = getStorePath(filePath);
  mkdirSync(dirname(path), { recursive: true });
  const tmpPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  renameSync(tmpPath, path);
}

export function mutateStore<T>(
  fn: (db: TillFXDatabase) => T,
  filePath?: string,
): T {
  const db = readStore(filePath);
  const result = fn(db);
  writeStore(db, filePath);
  return result;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${randomBytes(3).toString('hex')}`;
}

export function createShopRecord(
  input: {
    merchantId?: string | null;
    name: string;
    ownerAddress: Address;
    payoutAddress: Address;
    treasuryWallet: Address;
    agentWallet: Address;
    settlementCurrency?: 'USDT' | 'CNGN';
    registryTxHash?: Hex | null;
  },
  filePath?: string,
): ShopRecord {
  return mutateStore((db) => {
    const baseSlug = slugify(input.name);
    let slug = baseSlug;
    let suffix = 2;
    while (db.shops.some((s) => s.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const shop: ShopRecord = {
      id: `shop_${randomBytes(6).toString('hex')}`,
      merchantId: input.merchantId ?? null,
      slug,
      shopIdHash: idHash(slug),
      name: input.name.trim(),
      ownerAddress: input.ownerAddress,
      payoutAddress: input.payoutAddress,
      treasuryWallet: input.treasuryWallet,
      agentWallet: input.agentWallet,
      settlementCurrency: input.settlementCurrency ?? 'USDT',
      paused: false,
      registryTxHash: input.registryTxHash ?? null,
      createdAt: new Date().toISOString(),
    };
    db.shops.unshift(shop);
    return shop;
  }, filePath);
}

export function createSupplierRecord(
  input: {
    shopId: string;
    name: string;
    payoutAddress: Address;
    maxAutoPayCngnMinor: string;
    registryTxHash?: Hex | null;
  },
  filePath?: string,
): SupplierRecord {
  return mutateStore((db) => {
    const shop = db.shops.find((s) => s.id === input.shopId);
    if (!shop) throw new Error(`Shop not found: ${input.shopId}`);

    const baseSlug = slugify(input.name);
    let slug = baseSlug;
    let suffix = 2;
    while (db.suppliers.some((s) => s.shopId === input.shopId && s.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const supplier: SupplierRecord = {
      id: `sup_${randomBytes(6).toString('hex')}`,
      shopId: input.shopId,
      slug,
      supplierIdHash: idHash(`${shop.slug}:${slug}`),
      name: input.name.trim(),
      payoutAddress: input.payoutAddress,
      maxAutoPayCngnMinor: input.maxAutoPayCngnMinor,
      active: true,
      billToken: randomBytes(12).toString('hex'),
      registryTxHash: input.registryTxHash ?? null,
      createdAt: new Date().toISOString(),
    };
    db.suppliers.unshift(supplier);
    return supplier;
  }, filePath);
}

export function recordProof(
  input: Omit<ProofRecord, 'id' | 'createdAt'>,
  filePath?: string,
): ProofRecord {
  return mutateStore((db) => {
    const existing = db.proofs.find(
      (p) => p.txHash.toLowerCase() === input.txHash.toLowerCase() && p.kind === input.kind,
    );
    if (existing) return existing;
    const proof: ProofRecord = {
      ...input,
      id: `prf_${randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    db.proofs.unshift(proof);
    return proof;
  }, filePath);
}

/** Strips sensitive serialized session material before returning session state to browsers. */
export function toPublicSession(session: AltanaSessionRecord) {
  const { serializedSession: _omitted, ...safe } = session;
  void _omitted;
  const nowSec = Math.floor(Date.now() / 1000);
  const effectiveStatus =
    safe.status === 'active' && safe.expiry <= nowSec ? 'expired' : safe.status;
  return { ...safe, status: effectiveStatus };
}
