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
  status: 'pending' | 'awaiting_deposit' | 'paid' | 'swept' | 'failed' | 'expired' | 'cancelled';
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

/**
 * Verified live Celo Mainnet proof transactions permanently included so /proof and Dashboard
 * show real Celoscan receipts even on fresh serverless deployments.
 */
export const CANONICAL_MAINNET_PROOFS: ProofRecord[] = [
  {
    id: 'prf_altana_revoke_fa71',
    kind: 'altana_revoke',
    label: 'Revoked Altana session key (1-tx kill switch)',
    txHash: '0x1bedefb7e93a842f262e520e84842b38a7df26b1fa02fe90cb6a47a1978571b9',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    createdAt: '2026-12-05T11:52:48.742Z',
  },
  {
    id: 'prf_altana_grant_fa71',
    kind: 'altana_grant',
    label: 'Granted Altana session key ($25/wk cap, 7d expiry)',
    txHash: '0x1f474c8c5f3dced6d320bef6a7feb64f72cf9ffe96435b6d3d32d425f50d6973',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    createdAt: '2026-12-05T11:52:10.067Z',
  },
  {
    id: 'prf_switch_deposit_2000',
    kind: 'switch_ramp',
    label: 'Naira bank deposit (₦2,000)',
    txHash: '0x8ba4084fac7553861e9456ce49a14b2ec08ab12ba1e10ec9905f674c226011dd',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    amountLabel: '+$1.37 USDT',
    createdAt: '2026-12-05T11:25:19.000Z',
  },
  {
    id: 'prf_cngn_payout_lucky',
    kind: 'cngn_payout',
    label: 'Paid Lucky',
    txHash: '0x19be7bd36a8d24385640401fb2c2d5d5e9bdb731e754fb4048bf8eadc59a7a54',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0x06EfA70F3bfaa3aa539D6b7438032b925dFFa878',
    amountLabel: '-₦200 cNGN',
    createdAt: '2026-12-05T10:54:25.259Z',
  },
  {
    id: 'prf_supplier_lucky',
    kind: 'supplier_register',
    label: 'Verified supplier · Lucky',
    txHash: '0x10d2d519a895a9d07cc0b5f78d010d0552db5ff92e2ca2bf8fee0b48c455d2a7',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0x06EfA70F3bfaa3aa539D6b7438032b925dFFa878',
    createdAt: '2026-12-05T10:49:44.680Z',
  },
  {
    id: 'prf_shop_monaco',
    kind: 'shop_register',
    label: 'Shop registered · Monaco',
    txHash: '0xdeccabd22453cc11aea27d5c973f4130efe6ed63744d81e0f03fa842529a514f',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    createdAt: '2026-12-05T10:47:09.817Z',
  },
  {
    id: 'prf_textile_fx_usdt_cngn',
    kind: 'textile_swap',
    label: 'Converted 1 USDT → 1,448.58 cNGN',
    txHash: '0x83e73e8cef7ade9beb911f5bdf28f6b13ae47045a4c3f1df780bf9f12c60b5e6',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    amountLabel: '+₦1,448.58 cNGN',
    createdAt: '2026-12-03T17:34:20.245Z',
  },
  {
    id: 'prf_x402_block_84312695',
    kind: 'x402_checkout',
    label: 'AI checkout payment (x402)',
    txHash: '0x1240e30a86a371cced51747d85b93f846fdcc87e95991a7d3778107afa97f196',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    amountLabel: '+$0.03 USDT',
    createdAt: '2026-12-02T12:10:53.554Z',
  },
  {
    id: 'prf_supplier_kano_beans',
    kind: 'supplier_register',
    label: 'Verified supplier · Kano Beans Ltd',
    txHash: '0x3697e692e371931a129e35f5be7e47867e8a195373585951462aedc7bc8be03f',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    createdAt: '2026-12-02T12:06:33.000Z',
  },
  {
    id: 'prf_shop_demo_roasters',
    kind: 'shop_register',
    label: 'Shop registered · Demo Roasters',
    txHash: '0x26d92074fe62689ab07134bc34fa2e0a028e45dc17aaa73df8a7484988a38d5e',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    createdAt: '2026-12-02T12:06:28.000Z',
  },
  {
    id: 'prf_registry_deploy',
    kind: 'registry_deploy',
    label: 'Deployed TillFXRegistry (Confirmation of Payee)',
    txHash: '0x258a7dea8150e9498da19a9f54cf16e5d7018edbda2330ce4d110f433bb5689e',
    attributionTag: 'celo_5fd48c169d70',
    recipient: '0x03d44c4127bd2ebf0d7c4216c072f217248f931e',
    createdAt: '2026-12-01T14:40:00.000Z',
  },
  {
    id: 'prf_erc8004_10199',
    kind: 'erc8004_register',
    label: 'Registered TillFX ERC-8004 Agent #10199 on Celo Mainnet',
    txHash: '0x2bf89adce47d6739908b0fe7597a47215f1fd4498a9b3f50fc586904d21ac7ac',
    attributionTag: 'celo_5fd48c169d70',
    createdAt: '2026-12-01T13:36:00.000Z',
  },
];

export function mergeCanonicalProofs(recorded: ProofRecord[]): ProofRecord[] {
  const seen = new Set(recorded.map((p) => p.txHash.toLowerCase()));
  const extras = CANONICAL_MAINNET_PROOFS.filter(
    (p) => !seen.has(p.txHash.toLowerCase()),
  );
  return [...recorded, ...extras].sort(
    (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
  );
}

export function getStorePath(override?: string): string {
  if (override) return override;
  if (process.env.TILLFX_DATA_FILE) return resolve(process.env.TILLFX_DATA_FILE);
  const dataDir = process.env.TILLFX_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (dataDir) return resolve(dataDir, 'tillfx-store.json');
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

export const ORDER_EXPIRY_MS = 30 * 60 * 1000;

/**
 * Automatically expires unpaid checkout orders older than 30 minutes (matching the
 * 30-minute Switch virtual account and Textile FX quote window).
 */
export function expireStaleOrders(nowMs = Date.now(), filePath?: string): number {
  const db = readStore(filePath);
  const staleIds: string[] = [];
  for (const ord of db.orders) {
    if (ord.status !== 'pending' && ord.status !== 'awaiting_deposit') continue;
    const createdMs = Date.parse(ord.createdAt);
    if (!Number.isNaN(createdMs) && nowMs - createdMs >= ORDER_EXPIRY_MS) {
      staleIds.push(ord.id);
    }
  }
  if (staleIds.length === 0) return 0;

  const staleSet = new Set(staleIds);
  mutateStore((d) => {
    for (const ord of d.orders) {
      if (staleSet.has(ord.id) && (ord.status === 'pending' || ord.status === 'awaiting_deposit')) {
        ord.status = 'expired';
        ord.switchReference = null;
      }
    }
  }, filePath);
  return staleIds.length;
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
