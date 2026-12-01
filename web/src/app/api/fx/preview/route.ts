import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CELO_TOKENS } from '@/lib/celo';
import { computeNgnPerUsdt, previewTextileSwap } from '@/lib/textile-fx';

const previewQuerySchema = z.object({
  direction: z.enum(['usdt_to_cngn', 'cngn_to_usdt']).default('cngn_to_usdt'),
  amount: z.string().regex(/^\d+(\.\d{1,6})?$/).default('1500'),
});

function toMinorUnits(decimalStr: string, decimals = 6): string {
  const [whole, frac = ''] = decimalStr.split('.');
  const padded = frac.padEnd(decimals, '0').slice(0, decimals);
  return (BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded)).toString();
}

export async function GET(request: NextRequest) {
  const parsed = previewQuerySchema.safeParse({
    direction: request.nextUrl.searchParams.get('direction') ?? undefined,
    amount: request.nextUrl.searchParams.get('amount') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid query parameters', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { direction, amount } = parsed.data;
  const sellToken =
    direction === 'usdt_to_cngn'
      ? CELO_TOKENS.USDT.address
      : CELO_TOKENS.CNGN.address;
  const buyToken =
    direction === 'usdt_to_cngn'
      ? CELO_TOKENS.CNGN.address
      : CELO_TOKENS.USDT.address;
  const sellAmount = toMinorUnits(amount, 6);

  try {
    const preview = await previewTextileSwap({ sellToken, buyToken, sellAmount });
    const ngnPerUsdt =
      preview.status === 'preview' && preview.sellAmount && preview.buyAmount
        ? computeNgnPerUsdt({
            sellToken,
            sellAmount: preview.sellAmount,
            buyAmount: preview.buyAmount,
          })
        : null;

    return NextResponse.json({
      direction,
      sellToken,
      buyToken,
      preview,
      ngnPerUsdt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch Textile FX preview' },
      { status: 502 },
    );
  }
}
