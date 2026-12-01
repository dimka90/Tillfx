import { NextRequest, NextResponse } from 'next/server';
import { isAddress, type Address } from 'viem';
import { z } from 'zod';
import { getCurrentMerchant } from '@/lib/auth';
import { idHash } from '@/lib/celo';
import { getAgentAddress, registerShopOnChain } from '@/lib/registry-client';
import { createShopRecord, readStore, recordProof, slugify, toPublicSession } from '@/lib/store';

const createShopSchema = z.object({
  name: z.string().trim().min(2).max(80),
  payoutAddress: z.string().refine((v) => isAddress(v), 'Invalid payout address'),
  treasuryWallet: z.string().refine((v) => isAddress(v), 'Invalid treasury wallet').optional(),
  settlementCurrency: z.enum(['USDT', 'CNGN']).default('USDT'),
});

export async function GET() {
  const db = readStore();
  return NextResponse.json({
    shops: db.shops,
    suppliers: db.suppliers,
    sessions: db.sessions.map(toPublicSession),
    defaultAgentWallet: getAgentAddress(),
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createShopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shop payload', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const agentWallet =
    getAgentAddress() ?? (parsed.data.payoutAddress as Address);
  const treasuryWallet = (parsed.data.treasuryWallet ?? agentWallet) as Address;
  const payoutAddress = parsed.data.payoutAddress as Address;

  let registryTxHash = null;
  let onChainWarning: string | null = null;
  try {
    const projectedSlug = slugify(parsed.data.name);
    const onChain = await registerShopOnChain({
      shopIdHash: idHash(projectedSlug),
      name: parsed.data.name,
      payoutAddress,
      treasuryWallet,
      agentWallet,
    });
    if (onChain) {
      registryTxHash = onChain.txHash;
      recordProof({
        kind: 'shop_register',
        label: `Registered shop "${parsed.data.name}" on TillFXRegistry`,
        txHash: onChain.txHash,
        attributionTag: onChain.tag,
        recipient: payoutAddress,
      });
    }
  } catch (err) {
    onChainWarning =
      err instanceof Error ? err.message : 'On-chain TillFXRegistry registration skipped';
  }

  const merchant = await getCurrentMerchant();
  const shop = createShopRecord({
    merchantId: merchant?.id ?? null,
    name: parsed.data.name,
    ownerAddress: agentWallet,
    payoutAddress,
    treasuryWallet,
    agentWallet,
    settlementCurrency: parsed.data.settlementCurrency,
    registryTxHash,
  });

  return NextResponse.json({ shop, onChainWarning }, { status: 201 });
}
