import { NextRequest, NextResponse } from 'next/server';
import { expireStaleOrders, mutateStore, readStore } from '@/lib/store';
import { getSwitchConfig, getSwitchPaymentStatus } from '@/lib/switch';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  expireStaleOrders();
  const { orderId } = await context.params;
  const db = readStore();
  const initialOrder = db.orders.find((o) => o.id === orderId);
  if (!initialOrder) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  let order = initialOrder;
  const shop = db.shops.find((s) => s.id === initialOrder.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  // Live Switch bank-transfer reconciliation when polling an awaiting_deposit order
  if (order.status === 'awaiting_deposit' && order.switchReference && getSwitchConfig().configured) {
    const switchState = await getSwitchPaymentStatus(order.switchReference).catch(() => null);
    const normalized = switchState?.status?.toUpperCase() ?? '';
    if (
      normalized === 'COMPLETED' ||
      normalized === 'SUCCESS' ||
      normalized === 'SETTLED' ||
      normalized === 'PAID'
    ) {
      const updated = mutateStore((d) => {
        const target = d.orders.find((o) => o.id === orderId);
        if (!target) return null;
        target.status = 'paid';
        target.paidAt = new Date().toISOString();
        return target;
      });
      if (updated) order = updated;
    }
  }

  return NextResponse.json({
    order,
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      payoutAddress: shop.payoutAddress,
      treasuryWallet: shop.treasuryWallet,
      settlementCurrency: shop.settlementCurrency,
      paused: shop.paused,
      registryTxHash: shop.registryTxHash,
    },
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await context.params;
  const db = readStore();
  const existing = db.orders.find((o) => o.id === orderId);
  if (!existing) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  if (existing.status === 'paid' || existing.status === 'swept') {
    return NextResponse.json(
      { error: 'Paid orders cannot be cancelled.' },
      { status: 400 },
    );
  }

  const updated = mutateStore((d) => {
    const target = d.orders.find((o) => o.id === orderId);
    if (!target) return null;
    target.status = 'cancelled';
    target.switchReference = null;
    return target;
  });

  return NextResponse.json({ ok: true, order: updated });
}
