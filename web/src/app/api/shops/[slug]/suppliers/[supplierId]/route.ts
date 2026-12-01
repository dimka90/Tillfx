import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { setSupplierActiveOnChain } from '@/lib/registry-client';
import { mutateStore, readStore } from '@/lib/store';

const patchSupplierSchema = z.object({
  active: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string; supplierId: string }> },
) {
  const { slug, supplierId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const db = readStore();
  const shop = db.shops.find((s) => s.slug === slug || s.id === slug);
  const existing = db.suppliers.find(
    (s) => s.id === supplierId && (!shop || s.shopId === shop.id),
  );
  if (!shop || !existing) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  }

  let onChainWarning: string | null = null;
  if (existing.registryTxHash) {
    try {
      await setSupplierActiveOnChain(shop.shopIdHash, existing.supplierIdHash, parsed.data.active);
    } catch (err) {
      onChainWarning = err instanceof Error ? err.message : 'On-chain status update skipped';
    }
  }

  const updated = mutateStore((d) => {
    const s = d.suppliers.find((item) => item.id === existing.id);
    if (!s) return null;
    s.active = parsed.data.active;
    return s;
  });

  return NextResponse.json({ supplier: updated, onChainWarning });
}
