import { NextRequest, NextResponse } from 'next/server';
import { isAddress, type Address } from 'viem';
import { z } from 'zod';
import { idHash } from '@/lib/celo';
import { registerShopOnChain, registerSupplierOnChain } from '@/lib/registry-client';
import { createSupplierRecord, mutateStore, readStore, recordProof, slugify } from '@/lib/store';

const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(80),
  payoutAddress: z.string().refine((v) => isAddress(v), 'Invalid Celo wallet address'),
  /** Auto-pay ceiling in whole cNGN (e.g., 15000 for ₦15,000). */
  maxAutoPayCngn: z.coerce.number().min(0).max(50_000_000).default(15000),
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
    suppliers: db.suppliers.filter((s) => s.shopId === shop.id),
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const db = readStore();
  const shop = db.shops.find((s) => s.slug === slug || s.id === slug);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid supplier payload', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const maxAutoPayMinor = BigInt(Math.round(parsed.data.maxAutoPayCngn * 1_000_000));
  const payoutAddress = parsed.data.payoutAddress as Address;

  let registryTxHash = null;
  let onChainWarning: string | null = null;
  try {
    // Ensure shop itself is anchored on TillFXRegistry before registering a supplier
    if (!shop.registryTxHash) {
      const shopAnchor = await registerShopOnChain({
        shopIdHash: shop.shopIdHash,
        name: shop.name,
        payoutAddress: shop.payoutAddress,
        treasuryWallet: shop.treasuryWallet,
        agentWallet: shop.agentWallet,
      }).catch(() => null);
      if (shopAnchor) {
        mutateStore((d) => {
          const target = d.shops.find((s) => s.id === shop.id);
          if (target) target.registryTxHash = shopAnchor.txHash;
        });
        recordProof({
          kind: 'shop_register',
          label: `Anchored shop "${shop.name}" on TillFXRegistry`,
          txHash: shopAnchor.txHash,
          attributionTag: shopAnchor.tag,
          recipient: shop.payoutAddress,
        });
      }
    }

    const projectedSupplierSlug = slugify(parsed.data.name);
    const onChain = await registerSupplierOnChain({
      shopIdHash: shop.shopIdHash,
      supplierIdHash: idHash(`${shop.slug}:${projectedSupplierSlug}`),
      name: parsed.data.name,
      payoutAddress,
      maxAutoPayMinor,
    });
    if (onChain) {
      registryTxHash = onChain.txHash;
      recordProof({
        kind: 'supplier_register',
        label: `Locked supplier "${parsed.data.name}" on TillFXRegistry (Confirmation of Payee)`,
        txHash: onChain.txHash,
        attributionTag: onChain.tag,
        recipient: payoutAddress,
      });
    }
  } catch (err) {
    onChainWarning =
      err instanceof Error ? err.message : 'On-chain supplier registration skipped';
  }

  const supplier = createSupplierRecord({
    shopId: shop.id,
    name: parsed.data.name,
    payoutAddress,
    maxAutoPayCngnMinor: maxAutoPayMinor.toString(),
    registryTxHash,
  });

  return NextResponse.json({ supplier, onChainWarning }, { status: 201 });
}
