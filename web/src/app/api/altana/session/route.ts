import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  altanaExplorerWalletUrl,
  CELO,
  createMerchantAltanaWallet,
  formatPermissionAllowlist,
  grantTillFXAgentSession,
} from '@/lib/altana';
import { requireAttributionTag } from '@/lib/celo';
import {
  getAgentAddress,
  getAgentPrivateKey,
  getRegistryAddress,
  getWalletBalances,
} from '@/lib/registry-client';
import { saveSessionPrivateKey } from '@/lib/session-keystore';
import {
  type AltanaSessionRecord,
  mutateStore,
  readStore,
  recordProof,
  toPublicSession,
} from '@/lib/store';

const grantSessionSchema = z.object({
  shopId: z.string().min(1),
  weeklyUsdtCap: z.coerce.number().positive().max(100_000).default(25),
  weeklyCngnCap: z.coerce.number().positive().max(100_000_000).default(35_000),
  durationDays: z.coerce.number().int().min(1).max(30).default(7),
});

export async function GET(request: NextRequest) {
  const shopId = request.nextUrl.searchParams.get('shopId');
  const db = readStore();
  const sessions = db.sessions
    .filter((s) => (!shopId ? true : s.shopId === shopId))
    .map(toPublicSession);

  const agentAddress = getAgentAddress();
  const registryAddress = getRegistryAddress();
  let balances = null;
  if (agentAddress) {
    balances = await getWalletBalances(agentAddress).catch(() => null);
  }

  return NextResponse.json({
    walletConfigured: Boolean(getAgentPrivateKey()),
    walletAddress: agentAddress,
    explorerUrl: agentAddress ? altanaExplorerWalletUrl(CELO, agentAddress) : null,
    balances,
    allowlist: formatPermissionAllowlist(registryAddress ?? undefined),
    sessions,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = grantSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid Altana session policy', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const pk = getAgentPrivateKey();
  if (!pk) {
    return NextResponse.json(
      {
        error:
          'AGENT_PRIVATE_KEY is not configured in .env yet. Add your funded Celo Mainnet wallet key to grant a live Altana Smart Agentic Wallet session key on-chain.',
      },
      { status: 400 },
    );
  }

  const registryAddress = getRegistryAddress() ?? undefined;
  const weeklyUsdtCapMinor = BigInt(Math.round(parsed.data.weeklyUsdtCap * 1_000_000));
  const weeklyCngnCapMinor = BigInt(Math.round(parsed.data.weeklyCngnCap * 1_000_000));
  const durationSeconds = parsed.data.durationDays * 24 * 60 * 60;

  try {
    const { wallet } = await createMerchantAltanaWallet(pk);
    const granted = await grantTillFXAgentSession({
      adminPrivateKey: pk,
      wallet,
      policy: {
        weeklyUsdtCapMinor,
        weeklyCngnCapMinor,
        durationSeconds,
        registryAddress,
      },
    });

    const sessionId = `ses_${randomBytes(6).toString('hex')}`;
    saveSessionPrivateKey(sessionId, granted.sessionPrivateKey);

    const record: AltanaSessionRecord = {
      id: sessionId,
      shopId: parsed.data.shopId,
      walletAddress: wallet.address,
      keyId: granted.keyId,
      keyHash: granted.keyHash,
      status: granted.status === 'granted' ? 'active' : 'revoked',
      weeklyUsdtCapMinor: weeklyUsdtCapMinor.toString(),
      weeklyCngnCapMinor: weeklyCngnCapMinor.toString(),
      expiry: granted.expiry,
      allowlist: formatPermissionAllowlist(registryAddress),
      grantTxHash: granted.transactionHash ?? null,
      revokeTxHash: null,
      serializedSession: granted.serialized,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };

    mutateStore((db) => {
      db.sessions.unshift(record);
    });

    if (granted.transactionHash) {
      recordProof({
        kind: 'altana_grant',
        label: `Granted Altana session key ($${parsed.data.weeklyUsdtCap} USD₮/wk cap, ${parsed.data.durationDays}d expiry)`,
        txHash: granted.transactionHash,
        attributionTag: requireAttributionTag(),
        recipient: wallet.address,
      });
    }

    return NextResponse.json({ session: toPublicSession(record) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Altana session grant failed on Celo Mainnet',
      },
      { status: 502 },
    );
  }
}
