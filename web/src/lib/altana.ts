import {
  altanaExplorerWalletUrl,
  CELO,
  createClient,
  deserializeSession,
  PERMIT2_ADDRESS,
  serializeSession,
  signerFromPrivateKey,
  type Call,
  type CallPermission,
  type SerializedSession,
  type Session,
  type SessionPermissions,
  type Signer,
  type SpendPermission,
  type Wallet,
} from '@altananetwork/sdk';
import type { Address, Hex } from 'viem';
import { generatePrivateKey } from 'viem/accounts';
import {
  CELO_TOKENS,
  requireAttributionTag,
  TEXTILE_LIMIT_ORDER_REACTOR,
} from './celo';

export interface TillFXSessionPolicyInput {
  /** Weekly USD₮ spend cap in 6-decimal minor units (e.g. 50_000_000n = 50 USD₮). */
  weeklyUsdtCapMinor: bigint;
  /** Weekly cNGN spend cap in 6-decimal minor units (e.g. 75_000_000_000n = 75,000 cNGN). */
  weeklyCngnCapMinor: bigint;
  /** Session duration in seconds (default: 7 days). */
  durationSeconds?: number;
  /** Optional TillFXRegistry address for on-chain settlement recording. */
  registryAddress?: Address;
  /** Optional period override (default: 'week'). */
  period?: SpendPermission['period'];
}

export function buildTillFXAgentPermissions(
  input: TillFXSessionPolicyInput,
): SessionPermissions {
  const period = input.period ?? 'week';
  const calls: CallPermission[] = [
    { to: TEXTILE_LIMIT_ORDER_REACTOR },
    { to: PERMIT2_ADDRESS },
    { to: CELO_TOKENS.USDT.address, signature: 'approve(address,uint256)' },
    { to: CELO_TOKENS.CNGN.address, signature: 'approve(address,uint256)' },
    { to: CELO_TOKENS.CNGN.address, signature: 'transfer(address,uint256)' },
  ];

  if (input.registryAddress) {
    calls.push({
      to: input.registryAddress,
      signature:
        'recordSettlement(bytes32,bytes32,bytes32,address,uint256,address,bytes32,uint8)',
    });
  }

  const spend: SpendPermission[] = [
    {
      token: CELO_TOKENS.USDT.address,
      limit: input.weeklyUsdtCapMinor,
      period,
    },
    {
      token: CELO_TOKENS.CNGN.address,
      limit: input.weeklyCngnCapMinor,
      period,
    },
  ];

  return { calls, spend };
}

export function formatPermissionAllowlist(registryAddress?: Address): string[] {
  const items = [
    `Textile FX LimitOrderReactor (${TEXTILE_LIMIT_ORDER_REACTOR})`,
    `Permit2 (${PERMIT2_ADDRESS})`,
    `USD₮.approve(address,uint256) [raw USD₮.transfer BLOCKED]`,
    `cNGN.approve(address,uint256)`,
    `cNGN.transfer(address,uint256)`,
  ];
  if (registryAddress) {
    items.push(`TillFXRegistry.recordSettlement (...) (${registryAddress})`);
  }
  return items;
}

export function createTillFXAltanaClient(options?: {
  attributionTag?: string;
  appUrl?: string;
}) {
  const tag = requireAttributionTag(options?.attributionTag);
  const appUrl =
    options?.appUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    'https://github.com/dimka90/Tillfx';

  return createClient({
    chains: [CELO],
    defaultChainId: CELO.chainId,
    appCode: tag,
    agentIdentity: {
      name: 'TillFX Agent',
      description:
        'Scam-proof merchant checkout, Textile FX (USD₮ <-> cNGN) treasury, and supplier bill-pay agent on Celo Mainnet.',
      endpoint: `${appUrl.replace(/\/+$/, '')}/api/agent-card`,
    },
  });
}

export async function createMerchantAltanaWallet(adminPrivateKey: Hex) {
  const client = createTillFXAltanaClient();
  const signer = signerFromPrivateKey(adminPrivateKey);
  const wallet = await client.createWallet({ signer });
  return {
    client,
    signer,
    wallet,
    explorerUrl: altanaExplorerWalletUrl(CELO, wallet.address),
  };
}

export async function grantTillFXAgentSession(params: {
  adminPrivateKey: Hex;
  wallet: Wallet;
  policy: TillFXSessionPolicyInput;
  sessionPrivateKey?: Hex;
}) {
  const client = createTillFXAltanaClient();
  const signer = signerFromPrivateKey(params.adminPrivateKey);
  const sessionPrivateKey = params.sessionPrivateKey ?? generatePrivateKey();
  const sessionSigner = signerFromPrivateKey(sessionPrivateKey);
  const permissions = buildTillFXAgentPermissions(params.policy);
  const durationSeconds = params.policy.durationSeconds ?? 7 * 24 * 60 * 60;
  const expiry = Math.floor(Date.now() / 1000) + durationSeconds;

  const granted = await client.grantSession({
    wallet: params.wallet,
    signer,
    sessionSigner,
    permissions,
    expiry,
  });

  return {
    session: granted as Session,
    sessionPrivateKey,
    serialized: serializeSession(granted),
    keyId: granted.keyId,
    keyHash: granted.keyHash,
    transactionHash: granted.transactionHash,
    status: granted.status,
    expiry,
  };
}

export async function executeWithTillFXSession(params: {
  session: Session;
  calls: Call | readonly Call[];
  feeToken?: Address;
}) {
  const client = createTillFXAltanaClient();
  return client.execute({
    session: params.session,
    calls: params.calls,
    ...(params.feeToken ? { feeToken: params.feeToken } : {}),
  });
}

export async function revokeTillFXAgentSession(params: {
  adminPrivateKey: Hex;
  wallet: Wallet;
  session: Session;
}) {
  const client = createTillFXAltanaClient();
  const signer = signerFromPrivateKey(params.adminPrivateKey);
  return client.revokeSession({
    wallet: params.wallet,
    signer,
    session: params.session,
  });
}

export function restoreTillFXSession(
  stored: SerializedSession,
  sessionSigner: Signer,
): Session {
  return deserializeSession(stored, sessionSigner);
}

export {
  altanaExplorerWalletUrl,
  CELO,
  deserializeSession,
  serializeSession,
  signerFromPrivateKey,
  type SerializedSession,
  type Session,
  type Wallet,
};
