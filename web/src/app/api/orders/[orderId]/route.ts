import { NextRequest, NextResponse } from 'next/server';
import { readStore } from '@/lib/store';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await context.params;
  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  const shop = db.shops.find((s) => s.id === order.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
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
