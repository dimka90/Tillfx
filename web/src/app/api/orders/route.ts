import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CELO_TOKENS } from '@/lib/celo';
import { getAgentAddress } from '@/lib/registry-client';
import {
  createShopRecord,
  expireStaleOrders,
  mutateStore,
  type OrderRecord,
  readStore,
} from '@/lib/store';
import { previewTextileSwap } from '@/lib/textile-fx';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const createOrderSchema = z.object({
  shopSlug: z.string().trim().min(1).default('demo-roasters'),
  amountNgn: z.coerce.number().positive().max(50_000_000),
  description: z.string().trim().min(1).max(160).default('Checkout order'),
  reference: z.string().trim().max(64).optional(),
  paymentMethod: z
    .enum(['cngn_wallet', 'usdt_wallet', 'x402', 'switch_bank'])
    .default('cngn_wallet'),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  expireStaleOrders();
  const shopId = request.nextUrl.searchParams.get('shopId');
  const db = readStore();
  const orders = shopId ? db.orders.filter((o) => o.shopId === shopId) : db.orders;
  return NextResponse.json({ orders }, { headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid checkout order payload', details: parsed.error.flatten() },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  let db = readStore();
  let shop = db.shops.find(
    (s) => s.slug === parsed.data.shopSlug || s.id === parsed.data.shopSlug,
  );

  // Auto-provision default demo store when integrating via /demo-shop or checkout.js out of the box
  if (!shop && parsed.data.shopSlug === 'demo-roasters') {
    const defaultWallet =
      getAgentAddress() ?? ('0xc2eC7f941DA344A70203Efd433185A92641E4C1d' as const);
    shop = createShopRecord({
      name: 'Demo Roasters',
      ownerAddress: defaultWallet,
      payoutAddress: defaultWallet,
      treasuryWallet: defaultWallet,
      agentWallet: defaultWallet,
      settlementCurrency: 'USDT',
    });
    db = readStore();
  }

  if (!shop) {
    return NextResponse.json(
      { error: `Shop "${parsed.data.shopSlug}" not found. Register it in /dashboard first.` },
      { status: 404, headers: CORS_HEADERS },
    );
  }
  if (shop.paused) {
    return NextResponse.json(
      { error: `Shop "${shop.name}" is currently paused.` },
      { status: 403, headers: CORS_HEADERS },
    );
  }

  const amountCngnMinor = BigInt(Math.round(parsed.data.amountNgn * 1_000_000));

  // Quote live USD₮ equivalent via Textile FX on Celo Mainnet
  let amountUsdtMinor: bigint;
  try {
    const preview = await previewTextileSwap({
      sellToken: CELO_TOKENS.CNGN.address,
      buyToken: CELO_TOKENS.USDT.address,
      sellAmount: amountCngnMinor.toString(),
    });
    if (preview.status === 'preview' && preview.buyAmount) {
      amountUsdtMinor = BigInt(preview.buyAmount);
    } else {
      amountUsdtMinor = BigInt(Math.max(10_000, Math.ceil((parsed.data.amountNgn / 1450) * 1e6)));
    }
  } catch {
    amountUsdtMinor = BigInt(Math.max(10_000, Math.ceil((parsed.data.amountNgn / 1450) * 1e6)));
  }

  const orderId = `ord_${randomBytes(6).toString('hex')}`;
  const order: OrderRecord = {
    id: orderId,
    shopId: shop.id,
    reference: parsed.data.reference || `TFX-${randomBytes(4).toString('hex').toUpperCase()}`,
    description: parsed.data.description,
    amountNgnMinor: amountCngnMinor.toString(),
    amountUsdtMinor: amountUsdtMinor.toString(),
    paymentMethod: parsed.data.paymentMethod,
    status: 'pending',
    payerAddress: null,
    txHash: null,
    fxTxHash: null,
    switchReference: null,
    createdAt: new Date().toISOString(),
    paidAt: null,
  };

  mutateStore((d) => {
    d.orders.unshift(order);
  });

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') ||
    request.nextUrl.origin;

  return NextResponse.json(
    {
      order,
      shop: {
        id: shop.id,
        slug: shop.slug,
        name: shop.name,
        payoutAddress: shop.payoutAddress,
        treasuryWallet: shop.treasuryWallet,
        settlementCurrency: shop.settlementCurrency,
      },
      checkoutUrl: `${baseUrl}/pay/${order.id}`,
      x402Url: `${baseUrl}/api/x402/pay/${order.id}`,
    },
    { status: 201, headers: CORS_HEADERS },
  );
}
