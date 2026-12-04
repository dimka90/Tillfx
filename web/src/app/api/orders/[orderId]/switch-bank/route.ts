import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSwitchConfig, initiateSwitchBankOnramp } from '@/lib/switch';
import { expireStaleOrders, mutateStore, readStore } from '@/lib/store';

/**
 * Generates a live Nigerian bank virtual account via Switch (`celo:usdt`) for this TillFX order.
 * Shopper pays NGN via any Nigerian bank app -> Switch settles USD₮ straight into the merchant's Celo treasury.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  expireStaleOrders();
  const { orderId } = await context.params;
  const db = readStore();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  if (order.status === 'expired' || order.status === 'cancelled') {
    return NextResponse.json(
      { error: 'This payment link has expired or been cancelled. Please create a new checkout.' },
      { status: 410 },
    );
  }
  const shop = db.shops.find((s) => s.id === order.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  const cfg = getSwitchConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      { error: 'SWITCH_API_KEY is not configured in .env.' },
      { status: 400 },
    );
  }

  const amountNgn = Math.ceil(Number(BigInt(order.amountNgnMinor)) / 1e6);

  try {
    const onramp = await initiateSwitchBankOnramp({
      reference: order.switchReference ?? randomUUID(),
      amountNgn,
      walletAddress: shop.treasuryWallet,
      holderName: shop.name,
    });

    mutateStore((d) => {
      const target = d.orders.find((o) => o.id === order.id);
      if (target && target.status === 'pending') {
        target.status = 'awaiting_deposit';
        target.paymentMethod = 'switch_bank';
        target.switchReference = onramp.reference;
      }
    });

    return NextResponse.json({
      asset: cfg.asset,
      settlementWallet: shop.treasuryWallet,
      onramp,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not generate Nigerian virtual bank account from Switch.',
      },
      { status: 502 },
    );
  }
}

/**
 * Cancels an unpaid virtual bank transfer session and returns the order to `pending`
 * so the customer can safely abort or choose another payment method.
 */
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
      { error: 'This order is already paid and cannot be cancelled.' },
      { status: 400 },
    );
  }

  const updated = mutateStore((d) => {
    const target = d.orders.find((o) => o.id === orderId);
    if (!target) return null;
    target.status = 'pending';
    target.switchReference = null;
    return target;
  });

  return NextResponse.json({ ok: true, order: updated });
}
