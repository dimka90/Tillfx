import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createMerchantAltanaWallet,
  restoreTillFXSession,
  revokeTillFXAgentSession,
  signerFromPrivateKey,
} from '@/lib/altana';
import { requireAttributionTag } from '@/lib/celo';
import { getAgentPrivateKey } from '@/lib/registry-client';
import { deleteSessionPrivateKey, loadSessionPrivateKey } from '@/lib/session-keystore';
import { mutateStore, readStore, recordProof, toPublicSession } from '@/lib/store';

const revokeSchema = z.object({
  sessionId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const pk = getAgentPrivateKey();
  if (!pk) {
    return NextResponse.json(
      { error: 'AGENT_PRIVATE_KEY is required to revoke an Altana session on-chain.' },
      { status: 400 },
    );
  }

  const db = readStore();
  const existing = db.sessions.find((s) => s.id === parsed.data.sessionId);
  if (!existing) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  if (existing.status === 'revoked') {
    return NextResponse.json({ session: toPublicSession(existing) });
  }
  if (!existing.serializedSession) {
    return NextResponse.json(
      { error: 'Session record has no serialized Altana session payload.' },
      { status: 400 },
    );
  }

  const sessionKey = loadSessionPrivateKey(existing.id);
  if (!sessionKey) {
    return NextResponse.json(
      { error: 'Local session signer key not found for this session.' },
      { status: 400 },
    );
  }

  try {
    const { wallet } = await createMerchantAltanaWallet(pk);
    const liveSession = restoreTillFXSession(
      existing.serializedSession,
      signerFromPrivateKey(sessionKey),
    );
    const revoked = await revokeTillFXAgentSession({
      adminPrivateKey: pk,
      wallet,
      session: liveSession,
    });

    const revokeTxHash = revoked.transactionHash ?? null;
    deleteSessionPrivateKey(existing.id);

    const updated = mutateStore((d) => {
      const target = d.sessions.find((s) => s.id === existing.id);
      if (!target) return null;
      target.status = 'revoked';
      target.revokeTxHash = revokeTxHash;
      target.revokedAt = new Date().toISOString();
      return target;
    });

    if (revokeTxHash) {
      recordProof({
        kind: 'altana_revoke',
        label: `Revoked Altana session key ${existing.id} in 1 transaction`,
        txHash: revokeTxHash,
        attributionTag: requireAttributionTag(),
        recipient: wallet.address,
      });
    }

    return NextResponse.json({
      session: updated ? toPublicSession(updated) : null,
      revokeTxHash,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Failed to revoke Altana session',
      },
      { status: 502 },
    );
  }
}
