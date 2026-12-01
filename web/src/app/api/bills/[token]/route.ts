import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { inspectSupplierBill } from '@/lib/bill-guard';
import {
  type BillRecord,
  mutateStore,
  readStore,
} from '@/lib/store';
import { settleSupplierBillOnCelo } from '@/lib/supplier-payout';

const submitBillSchema = z.object({
  rawText: z.string().trim().min(5).max(4000),
  executeIfApproved: z.boolean().default(false),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const db = readStore();
  const supplier = db.suppliers.find((s) => s.billToken === token);
  if (!supplier) {
    return NextResponse.json({ error: 'Invalid or unknown supplier bill link' }, { status: 404 });
  }
  const shop = db.shops.find((s) => s.id === supplier.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  const bills = db.bills.filter((b) => b.supplierId === supplier.id);
  return NextResponse.json({
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      paused: shop.paused,
      treasuryWallet: shop.treasuryWallet,
    },
    supplier: {
      id: supplier.id,
      name: supplier.name,
      payoutAddress: supplier.payoutAddress,
      maxAutoPayCngnMinor: supplier.maxAutoPayCngnMinor,
      active: supplier.active,
      registryTxHash: supplier.registryTxHash,
    },
    bills,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const body = await request.json().catch(() => null);
  const parsedBody = submitBillSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: 'Please paste a supplier invoice or bill (5-4000 chars).' },
      { status: 400 },
    );
  }

  const db = readStore();
  const supplier = db.suppliers.find((s) => s.billToken === token);
  if (!supplier) {
    return NextResponse.json({ error: 'Invalid supplier bill link' }, { status: 404 });
  }
  const shop = db.shops.find((s) => s.id === supplier.shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const activeSession =
    db.sessions.find(
      (s) => s.shopId === shop.id && s.status === 'active' && s.expiry > nowSec,
    ) ?? null;

  const inspection = await inspectSupplierBill({
    shop,
    supplier,
    rawText: parsedBody.data.rawText,
    existingBills: db.bills,
    activeSession,
  });

  const bill: BillRecord = {
    id: `bill_${randomBytes(6).toString('hex')}`,
    shopId: shop.id,
    supplierId: supplier.id,
    supplierName: supplier.name,
    rawText: parsedBody.data.rawText,
    parsedAmountCngnMinor: inspection.parsedAmountCngnMinor,
    parsedDescription: inspection.parsed.description,
    claimedPayoutAddress: inspection.parsed.claimedAddress,
    lockedPayoutAddress: inspection.lockedPayoutAddress,
    verdict: inspection.verdict,
    riskFlags: inspection.riskFlags,
    steps: inspection.steps,
    status:
      inspection.verdict === 'blocked_scam'
        ? 'blocked'
        : inspection.verdict === 'needs_owner_approval'
          ? 'awaiting_owner'
          : 'pending_review',
    usdtSpentMinor: null,
    cngnPaidMinor: null,
    fxTxHash: null,
    payoutTxHash: null,
    registryTxHash: null,
    createdAt: new Date().toISOString(),
    paidAt: null,
  };

  let settlementError: string | null = null;
  if (bill.verdict === 'auto_approved' && parsedBody.data.executeIfApproved) {
    try {
      const settled = await settleSupplierBillOnCelo({
        shop,
        supplier,
        bill,
        activeSession,
      });
      bill.status = 'paid';
      bill.usdtSpentMinor = settled.usdtSpentMinor;
      bill.cngnPaidMinor = settled.cngnPaidMinor;
      bill.fxTxHash = settled.fxTxHash;
      bill.payoutTxHash = settled.payoutTxHash;
      bill.registryTxHash = settled.registryTxHash;
      bill.paidAt = new Date().toISOString();
    } catch (err) {
      settlementError =
        err instanceof Error ? err.message : 'On-chain settlement could not execute yet.';
    }
  }

  mutateStore((d) => {
    d.bills.unshift(bill);
  });

  return NextResponse.json(
    {
      bill,
      parserUsed: inspection.parsed.parserUsed,
      settlementError,
    },
    { status: 201 },
  );
}
