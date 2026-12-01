import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { setShopPausedOnChain } from '@/lib/registry-client';
import { mutateStore, readStore, toPublicSession } from '@/lib/store';

const patchShopSchema = z.object({
  paused: z.boolean().optional(),
  settlementCurrency: z.enum(['USDT', 'CNGN']).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const db = readStore();
  const shop = db.shops.find((s) => s.slug === slug || s.id === slug);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }
  return NextResponse.json({
    shop,
    suppliers: db.suppliers.filter((s) => s.shopId === shop.id),
    sessions: db.sessions.filter((s) => s.shopId === shop.id).map(toPublicSession),
    orders: db.orders.filter((o) => o.shopId === shop.id),
    bills: db.bills.filter((b) => b.shopId === shop.id),
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchShopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid update payload', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  let onChainWarning: string | null = null;
  const existing = readStore().shops.find((s) => s.slug === slug || s.id === slug);
  if (!existing) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  if (parsed.data.paused !== undefined && existing.registryTxHash) {
    try {
      await setShopPausedOnChain(existing.shopIdHash, parsed.data.paused);
    } catch (err) {
      onChainWarning = err instanceof Error ? err.message : 'On-chain pause update skipped';
    }
  }

  const updated = mutateStore((db) => {
    const shop = db.shops.find((s) => s.id === existing.id);
    if (!shop) return null;
    if (parsed.data.paused !== undefined) shop.paused = parsed.data.paused;
    if (parsed.data.settlementCurrency !== undefined) {
      shop.settlementCurrency = parsed.data.settlementCurrency;
    }
    return shop;
  });

  return NextResponse.json({ shop: updated, onChainWarning });
}
