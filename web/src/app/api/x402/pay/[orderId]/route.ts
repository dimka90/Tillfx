import { NextRequest, NextResponse } from 'next/server';
import type { Address, Hex } from 'viem';
import { formatMinorUnits, requireAttributionTag } from '@/lib/celo';
import { expireStaleOrders, mutateStore, readStore, recordProof } from '@/lib/store';
import {
  buildOrderX402Challenge,
  encodeX402Header,
  verifyAndSettleOrderX402,
} from '@/lib/x402';

/**
 * Celo Hosted x402 v2 Seller Endpoint (https://api.x402.celo.org).
 * Any autonomous AI agent can pay any TillFX order over HTTP 402 in cNGN (Permit2) or USD₮ (EIP-3009).
 */
export async function GET(
  request: NextRequest,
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
      { error: 'Order has expired or been cancelled.' },
      { status: 410 },
    );
  }
  const shop = db.shops.find((s) => s.id === order.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }
  if (shop.paused) {
    return NextResponse.json({ error: 'Shop is currently paused' }, { status: 403 });
  }

  // Already paid -> return verified merchant receipt immediately
  if (order.status === 'paid' || order.status === 'swept') {
    return NextResponse.json({
      receipt: {
        orderId: order.id,
        reference: order.reference,
        shop: shop.name,
        status: order.status,
        txHash: order.txHash,
        paidAt: order.paidAt,
      },
    });
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') || request.nextUrl.origin;
  const resourceUrl = `${baseUrl}/api/x402/pay/${order.id}`;
  const payTo = (process.env.X402_PAY_TO_ADDRESS?.trim() || shop.payoutAddress) as Address;

  const challenge = buildOrderX402Challenge({
    resourceUrl,
    description: `${shop.name} — ${order.description} (#${order.reference})`,
    payTo,
    amountCngnMinor: order.amountNgnMinor,
    amountUsdtMinor: order.amountUsdtMinor,
  });

  const paymentHeader =
    request.headers.get('payment-signature') ?? request.headers.get('x-payment');

  if (!paymentHeader) {
    return NextResponse.json(challenge, {
      status: 402,
      headers: {
        'PAYMENT-REQUIRED': encodeX402Header(challenge),
        'Cache-Control': 'no-store',
      },
    });
  }

  try {
    const result = await verifyAndSettleOrderX402({ paymentHeader, challenge });
    if (!result.ok) {
      return NextResponse.json(
        { ...challenge, error: result.reason },
        {
          status: result.status,
          headers: { 'PAYMENT-REQUIRED': encodeX402Header(challenge) },
        },
      );
    }

    const txHash = (result.settlement.transaction || null) as Hex | null;
    const payer = (result.settlement.payer || null) as Address | null;

    const updated = mutateStore((d) => {
      const target = d.orders.find((o) => o.id === order.id);
      if (!target) return null;
      target.status = 'paid';
      target.paymentMethod = 'x402';
      target.payerAddress = payer;
      target.txHash = txHash;
      target.paidAt = new Date().toISOString();
      return target;
    });

    if (txHash) {
      recordProof({
        kind: 'x402_checkout',
        label: `x402 agent checkout #${order.reference} settled for "${shop.name}" (${formatMinorUnits(result.requirement.amount)})`,
        txHash,
        attributionTag: requireAttributionTag(),
        recipient: payTo,
      });
    }

    return NextResponse.json(
      {
        paid: true,
        order: updated,
        settlement: result.settlement,
      },
      {
        status: 200,
        headers: {
          'PAYMENT-RESPONSE': encodeX402Header(result.settlement),
        },
      },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Celo x402 facilitator verification/settlement error',
      },
      { status: 502 },
    );
  }
}
