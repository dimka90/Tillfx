import { randomBytes } from 'node:crypto';
import type { Account, Address, Hex } from 'viem';
import {
  appendAttributionTag,
  CELO_CHAIN_ID,
  CELO_TOKENS,
  createCeloPublicClient,
  erc20Abi,
  PERMIT2_ADDRESS,
  requireAttributionTag,
} from './celo';

export const TEXTILE_FX_BASE_URL = 'https://api.textilecredit.com/v2';

export interface TextilePreviewRequest {
  chainId?: number;
  sellToken: Address;
  buyToken: Address;
  sellAmount?: string;
  buyAmount?: string;
}

export interface TextilePreviewResponse {
  status: 'preview' | 'no_quote';
  sellAmount?: string;
  buyAmount?: string;
  feeAmount?: string;
  takerPays?: string;
  rateRay?: string;
  availableSellAmount?: string;
}

export interface TakerControlProof {
  nonce: Hex;
  issuedAt: number;
  signature: Hex;
}

export interface TextileFirmQuoteRequest {
  chainId?: number;
  sellToken: Address;
  buyToken: Address;
  sellAmount?: string;
  buyAmount?: string;
  taker: Address;
  takerProof?: TakerControlProof;
}

export interface TextileTxPayload {
  to: Address;
  data: Hex;
  value?: string;
  gasLimit?: string;
}

export interface TextileFirmQuoteResponse {
  id?: string;
  status: 'quoted' | 'no_quote' | string;
  sellAmount?: string;
  buyAmount?: string;
  feeAmount?: string;
  rateRay?: string;
  expiresAt?: string;
  transactions?: {
    approval?: TextileTxPayload;
    permit2Approval?: TextileTxPayload;
    swap?: TextileTxPayload;
  };
  raw?: unknown;
}

/**
 * Converts a RAY-scaled (1e27) rate string from Textile FX into a readable decimal rate.
 * Example: rayToDecimalRate("689727917534571601247671", 6) -> 0.000689...
 */
export function rayToDecimalRate(rateRay: string, precision = 6): number {
  const ray = BigInt(rateRay);
  const scale = 10n ** BigInt(precision);
  const scaled = (ray * scale) / 10n ** 27n;
  return Number(scaled) / Number(scale);
}

/**
 * Computes human-readable Naira (cNGN) per 1 USD₮ from a preview or quote response.
 */
export function computeNgnPerUsdt(params: {
  sellToken: Address;
  sellAmount: string;
  buyAmount: string;
}): number {
  const sell = Number(BigInt(params.sellAmount)) / 1e6;
  const buy = Number(BigInt(params.buyAmount)) / 1e6;
  if (sell <= 0 || buy <= 0) return 0;
  const isSellingUsdt =
    params.sellToken.toLowerCase() === CELO_TOKENS.USDT.address.toLowerCase();
  return isSellingUsdt ? buy / sell : sell / buy;
}

/**
 * Signs Textile FX's EIP-712 `TakerControl` message for keyless wallet-only firm RFQ requests.
 */
export async function signTakerControlProof(
  account: Account & { signTypedData: NonNullable<Account['signTypedData']> },
  chainId: number = CELO_CHAIN_ID,
): Promise<TakerControlProof> {
  const nonce = `0x${randomBytes(32).toString('hex')}` as Hex;
  const issuedAt = Date.now();

  const signature = await account.signTypedData({
    domain: {
      name: 'Textile Taker Control',
      version: '1',
      chainId,
    },
    types: {
      TakerControl: [
        { name: 'taker', type: 'address' },
        { name: 'chainId', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'issuedAt', type: 'uint256' },
      ],
    },
    primaryType: 'TakerControl',
    message: {
      taker: account.address,
      chainId: BigInt(chainId),
      nonce,
      issuedAt: BigInt(issuedAt),
    },
  });

  return { nonce, issuedAt, signature };
}

/**
 * Free, indicative price check on Textile FX v2 (no liquidity lock, no wallet signature).
 */
export async function previewTextileSwap(
  params: TextilePreviewRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TextilePreviewResponse> {
  const body: Record<string, unknown> = {
    chainId: params.chainId ?? CELO_CHAIN_ID,
    sellToken: params.sellToken,
    buyToken: params.buyToken,
  };
  if (params.sellAmount) body.sellAmount = params.sellAmount;
  if (params.buyAmount) body.buyAmount = params.buyAmount;

  const res = await fetchImpl(`${TEXTILE_FX_BASE_URL}/rfq/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Textile FX preview failed (${res.status}): ${text}`);
  }

  const json = (await res.json()) as { data?: TextilePreviewResponse } & TextilePreviewResponse;
  return json.data ?? json;
}

/**
 * Solicits a firm, executable quote on Textile FX v2 on Celo Mainnet (42220).
 * Always leaves `includeAttribution` off when an API key is used so only TillFX's ERC-8021 tag is appended.
 */
export async function requestTextileFirmQuote(
  params: TextileFirmQuoteRequest,
  options?: { apiKey?: string; fetchImpl?: typeof fetch },
): Promise<TextileFirmQuoteResponse> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const apiKey = options?.apiKey ?? process.env.TEXTILE_API_KEY;

  const body: Record<string, unknown> = {
    chainId: params.chainId ?? CELO_CHAIN_ID,
    sellToken: params.sellToken,
    buyToken: params.buyToken,
    taker: params.taker,
  };
  if (params.sellAmount) body.sellAmount = params.sellAmount;
  if (params.buyAmount) body.buyAmount = params.buyAmount;
  if (params.takerProof) body.takerProof = params.takerProof;
  if (apiKey) body.includeAttribution = false;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetchImpl(`${TEXTILE_FX_BASE_URL}/rfq/request`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Textile FX firm quote failed (${res.status}): ${text}`);
  }

  const json = (await res.json()) as { data?: TextileFirmQuoteResponse } & TextileFirmQuoteResponse;
  const data = json.data ?? json;
  return { ...data, raw: json };
}

/**
 * Reports the broadcast transaction hash back to Textile FX v2 so makers track settlement.
 */
export async function submitTextileSwapHash(
  rfqId: string,
  txHash: Hex,
  options?: { apiKey?: string; fetchImpl?: typeof fetch },
): Promise<void> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const apiKey = options?.apiKey ?? process.env.TEXTILE_API_KEY;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetchImpl(`${TEXTILE_FX_BASE_URL}/rfq/${encodeURIComponent(rfqId)}/submit`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ txHash }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Textile FX submit failed (${res.status}): ${text}`);
  }
}

export async function getTextileQuoteStatus(
  rfqId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const res = await fetchImpl(`${TEXTILE_FX_BASE_URL}/rfq/${encodeURIComponent(rfqId)}`);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Textile FX status check failed (${res.status}): ${text}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

/**
 * Prepares the Textile FX swap transaction with our ERC-8021 attribution tag explicitly appended
 * to `transactions.swap.data` as required by Loops House rules.
 */
export function buildTaggedTextileSwapTx(
  quote: TextileFirmQuoteResponse,
  attributionTag?: string,
): { to: Address; data: Hex; value: bigint } {
  const swap = quote.transactions?.swap;
  if (!swap?.to || !swap?.data) {
    throw new Error(`Textile FX quote has no executable swap transaction (status: ${quote.status})`);
  }
  const tag = requireAttributionTag(attributionTag);
  return {
    to: swap.to,
    data: appendAttributionTag(swap.data, tag),
    value: swap.value ? BigInt(swap.value) : 0n,
  };
}

/**
 * Ensures ERC-20 & Permit2 allowances exist before executing a Textile FX swap, then broadcasts
 * the ERC-8021-tagged swap transaction and submits the hash back to Textile FX.
 */
export async function executeTaggedTextileSwap(params: {
  walletClient: {
    account: { address: Address };
    sendTransaction: (args: { to: Address; data: Hex; value?: bigint }) => Promise<Hex>;
    writeContract: (args: {
      address: Address;
      abi: typeof erc20Abi;
      functionName: 'approve';
      args: [Address, bigint];
    }) => Promise<Hex>;
  };
  sellToken: Address;
  quote: TextileFirmQuoteResponse;
  attributionTag?: string;
}): Promise<{ txHash: Hex; approvalTxHash?: Hex; permit2ApprovalTxHash?: Hex }> {
  const publicClient = createCeloPublicClient();
  const tag = requireAttributionTag(params.attributionTag);
  let approvalTxHash: Hex | undefined;
  let permit2ApprovalTxHash: Hex | undefined;

  if (params.quote.transactions?.approval?.to && params.quote.transactions.approval.data) {
    approvalTxHash = await params.walletClient.sendTransaction({
      to: params.quote.transactions.approval.to,
      data: appendAttributionTag(params.quote.transactions.approval.data, tag),
      value: params.quote.transactions.approval.value
        ? BigInt(params.quote.transactions.approval.value)
        : 0n,
    });
    await publicClient.waitForTransactionReceipt({ hash: approvalTxHash });
  } else {
    const sellAmount = params.quote.sellAmount ? BigInt(params.quote.sellAmount) : 0n;
    if (sellAmount > 0n) {
      const currentAllowance = await publicClient.readContract({
        address: params.sellToken,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [params.walletClient.account.address, PERMIT2_ADDRESS],
      });

      if (currentAllowance < sellAmount) {
        approvalTxHash = await params.walletClient.writeContract({
          address: params.sellToken,
          abi: erc20Abi,
          functionName: 'approve',
          args: [PERMIT2_ADDRESS, (1n << 256n) - 1n],
        });
        await publicClient.waitForTransactionReceipt({ hash: approvalTxHash });
      }
    }
  }

  if (
    params.quote.transactions?.permit2Approval?.to &&
    params.quote.transactions.permit2Approval.data
  ) {
    permit2ApprovalTxHash = await params.walletClient.sendTransaction({
      to: params.quote.transactions.permit2Approval.to,
      data: appendAttributionTag(params.quote.transactions.permit2Approval.data, tag),
      value: params.quote.transactions.permit2Approval.value
        ? BigInt(params.quote.transactions.permit2Approval.value)
        : 0n,
    });
    await publicClient.waitForTransactionReceipt({ hash: permit2ApprovalTxHash });
  }

  const swapTx = buildTaggedTextileSwapTx(params.quote, tag);
  const txHash = await params.walletClient.sendTransaction(swapTx);
  await publicClient.waitForTransactionReceipt({ hash: txHash });

  if (params.quote.id) {
    await submitTextileSwapHash(params.quote.id, txHash).catch(() => undefined);
  }

  return { txHash, approvalTxHash, permit2ApprovalTxHash };
}
