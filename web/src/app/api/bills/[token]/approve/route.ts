import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mutateStore, readStore } from '@/lib/store';
import { settleSupplierBillOnCelo } from '@/lib/supplier-payout';

const approveSchema = z.object({
  billId: z.string().min(1),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'billId is required' }, { status: 400 });
  }

  const db = readStore();
  const supplier = db.suppliers.find((s) => s.billToken === token);
  if (!supplier) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  }
  const shop = db.shops.find((s) => s.id === supplier.shopId);
  const bill = db.bills.find(
    (b) => b.id === parsed.data.billId && b.supplierId === supplier.id,
  );
  if (!shop || !bill) {
    return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
  }
  if (bill.verdict === 'blocked_scam') {
    return NextResponse.json(
      { error: 'Blocked scam / prompt-injected bills cannot be approved.' },
      { status: 403 },
    );
  }
  if (bill.status === 'paid') {
    return NextResponse.json({ bill });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const activeSession =
    db.sessions.find(
      (s) => s.shopId === shop.id && s.status === 'active' && s.expiry > nowSec,
    ) ?? null;

  try {
    const settled = await settleSupplierBillOnCelo({
      shop,
      supplier,
      bill,
      activeSession,
    });

    const updated = mutateStore((d) => {
      const target = d.bills.find((b) => b.id === bill.id);
      if (!target) return null;
      target.status = 'paid';
      target.usdtSpentMinor = settled.usdtSpentMinor;
      target.cngnPaidMinor = settled.cngnPaidMinor;
      target.fxTxHash = settled.fxTxHash;
      target.payoutTxHash = settled.payoutTxHash;
      target.registryTxHash = settled.registryTxHash;
      target.paidAt = new Date().toISOString();
      return target;
    });

    return NextResponse.json({
      bill: updated,
      executionPath: settled.executionPath,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Textile FX USD₮ -> cNGN settlement failed on Celo Mainnet.',
      },
      { status: 502 },
    );
  }
}
