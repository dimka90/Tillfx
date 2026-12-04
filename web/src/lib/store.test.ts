import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createShopRecord,
  createSupplierRecord,
  expireStaleOrders,
  mutateStore,
  ORDER_EXPIRY_MS,
  readStore,
  recordProof,
  toPublicSession,
} from './store';

describe('TillFX atomic local persistence store', () => {
  const dirs: string[] = [];

  function tempStoreFile() {
    const dir = mkdtempSync(join(tmpdir(), 'tillfx-store-'));
    dirs.push(dir);
    return join(dir, 'store.json');
  }

  afterEach(() => {
    while (dirs.length) {
      const dir = dirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('creates shops with unique slugs and registers verified suppliers with bill tokens', () => {
    const file = tempStoreFile();
    const addr = '0x1111111111111111111111111111111111111111' as const;
    const supAddr = '0x2222222222222222222222222222222222222222' as const;

    const shop1 = createShopRecord(
      {
        name: 'Lagos Roast Coffee',
        ownerAddress: addr,
        payoutAddress: addr,
        treasuryWallet: addr,
        agentWallet: addr,
      },
      file,
    );
    const shop2 = createShopRecord(
      {
        name: 'Lagos Roast Coffee',
        ownerAddress: addr,
        payoutAddress: addr,
        treasuryWallet: addr,
        agentWallet: addr,
      },
      file,
    );

    expect(shop1.slug).toBe('lagos-roast-coffee');
    expect(shop2.slug).toBe('lagos-roast-coffee-2');

    const supplier = createSupplierRecord(
      {
        shopId: shop1.id,
        name: 'Kano Beans Ltd',
        payoutAddress: supAddr,
        maxAutoPayCngnMinor: '15000000000',
      },
      file,
    );
    expect(supplier.billToken).toMatch(/^[0-9a-f]{24}$/);
    expect(supplier.payoutAddress).toBe(supAddr);

    const db = readStore(file);
    expect(db.shops).toHaveLength(2);
    expect(db.suppliers).toHaveLength(1);
  });

  it('deduplicates proofs by txHash+kind and redacts serializedSession for public views', () => {
    const file = tempStoreFile();
    const txHash =
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;
    const p1 = recordProof(
      { kind: 'textile_swap', label: 'Swap USDT->cNGN', txHash, attributionTag: 'celo_5fd48c169d70' },
      file,
    );
    const p2 = recordProof(
      { kind: 'textile_swap', label: 'Duplicate', txHash, attributionTag: 'celo_5fd48c169d70' },
      file,
    );
    expect(p1.id).toBe(p2.id);

    const pub = toPublicSession({
      id: 'ses_1',
      shopId: 'shop_1',
      walletAddress: '0x1111111111111111111111111111111111111111',
      keyId: null,
      keyHash: null,
      status: 'active',
      weeklyUsdtCapMinor: '50000000',
      weeklyCngnCapMinor: '75000000000',
      expiry: Math.floor(Date.now() / 1000) - 10,
      allowlist: [],
      grantTxHash: null,
      revokeTxHash: null,
      serializedSession: null,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    });
    expect('serializedSession' in pub).toBe(false);
    expect(pub.status).toBe('expired');

    mutateStore((d) => d.proofs.length, file);
  });

  it('auto-expires unpaid checkout orders older than 30 minutes while keeping fresh and paid orders', () => {
    const file = tempStoreFile();
    const now = Date.now();
    mutateStore((d) => {
      d.orders.push(
        {
          id: 'ord_stale',
          shopId: 'shop_1',
          reference: 'TFX-STALE',
          description: 'Old unpaid order',
          amountNgnMinor: '1500000000',
          amountUsdtMinor: '1040000',
          paymentMethod: 'switch_bank',
          status: 'awaiting_deposit',
          payerAddress: null,
          txHash: null,
          fxTxHash: null,
          switchReference: 'ref-old',
          createdAt: new Date(now - ORDER_EXPIRY_MS - 5_000).toISOString(),
          paidAt: null,
        },
        {
          id: 'ord_fresh',
          shopId: 'shop_1',
          reference: 'TFX-FRESH',
          description: 'Fresh order',
          amountNgnMinor: '1500000000',
          amountUsdtMinor: '1040000',
          paymentMethod: 'cngn_wallet',
          status: 'pending',
          payerAddress: null,
          txHash: null,
          fxTxHash: null,
          switchReference: null,
          createdAt: new Date(now - 5 * 60_000).toISOString(),
          paidAt: null,
        },
        {
          id: 'ord_paid',
          shopId: 'shop_1',
          reference: 'TFX-PAID',
          description: 'Old paid order',
          amountNgnMinor: '1500000000',
          amountUsdtMinor: '1040000',
          paymentMethod: 'x402',
          status: 'paid',
          payerAddress: null,
          txHash: null,
          fxTxHash: null,
          switchReference: null,
          createdAt: new Date(now - ORDER_EXPIRY_MS * 3).toISOString(),
          paidAt: new Date(now - ORDER_EXPIRY_MS * 2).toISOString(),
        },
      );
    }, file);

    const expiredCount = expireStaleOrders(now, file);
    expect(expiredCount).toBe(1);

    const db = readStore(file);
    expect(db.orders.find((o) => o.id === 'ord_stale')?.status).toBe('expired');
    expect(db.orders.find((o) => o.id === 'ord_stale')?.switchReference).toBeNull();
    expect(db.orders.find((o) => o.id === 'ord_fresh')?.status).toBe('pending');
    expect(db.orders.find((o) => o.id === 'ord_paid')?.status).toBe('paid');
  });
});
