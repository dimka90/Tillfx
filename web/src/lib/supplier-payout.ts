import { encodeFunctionData, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  executeWithTillFXSession,
  restoreTillFXSession,
  signerFromPrivateKey,
} from './altana';
import {
  CELO_TOKENS,
  createCeloPublicClient,
  createTaggedWalletClient,
  erc20Abi,
  formatMinorUnits,
  idHash,
  PERMIT2_ADDRESS,
  requireAttributionTag,
  tillFXRegistryAbi,
} from './celo';
import { getAgentPrivateKey, getRegistryAddress } from './registry-client';
import { loadSessionPrivateKey } from './session-keystore';
import {
  type AltanaSessionRecord,
  type BillRecord,
  type ShopRecord,
  type SupplierRecord,
  recordProof,
} from './store';
import {
  buildTaggedTextileSwapTx,
  executeTaggedTextileSwap,
  previewTextileSwap,
  requestTextileFirmQuote,
  signTakerControlProof,
  submitTextileSwapHash,
} from './textile-fx';

export interface SupplierPayoutResult {
  usdtSpentMinor: string;
  cngnPaidMinor: string;
  fxTxHash: Hex | null;
  payoutTxHash: Hex;
  registryTxHash: Hex | null;
  executionPath: 'altana_session' | 'tagged_eoa';
}

const ZERO_BYTES32 =
  '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex;

/**
 * Settles an approved supplier bill on Celo Mainnet:
 *  1. Checks if treasury already holds enough cNGN; if not, solicits a firm Textile FX quote (USD₮ -> cNGN).
 *  2. Executes any required ERC-8021-tagged Textile FX swap (via Altana session key if active, else tagged EOA).
 *  3. Transfers cNGN strictly to `supplier.payoutAddress` (never from bill text!).
 *  4. Records the settlement on `TillFXRegistry.sol` if deployed and logs all Celoscan proofs.
 */
export async function settleSupplierBillOnCelo(params: {
  shop: ShopRecord;
  supplier: SupplierRecord;
  bill: BillRecord;
  activeSession: AltanaSessionRecord | null;
}): Promise<SupplierPayoutResult> {
  const { shop, supplier, bill, activeSession } = params;
  if (!bill.parsedAmountCngnMinor) {
    throw new Error('Bill has no verified cNGN amount to settle.');
  }

  const pk = getAgentPrivateKey();
  if (!pk) {
    throw new Error(
      'AGENT_PRIVATE_KEY is not configured in .env. Fund your Celo wallet before executing live payouts.',
    );
  }

  const tag = requireAttributionTag();
  const targetCngnMinor = BigInt(bill.parsedAmountCngnMinor);
  const publicClient = createCeloPublicClient();
  const account = privateKeyToAccount(pk);

  // Check if treasury wallet already holds enough cNGN (e.g. from a prior Textile FX swap)
  const existingCngnBalance = await publicClient.readContract({
    address: CELO_TOKENS.CNGN.address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [account.address],
  });

  const needsSwap = existingCngnBalance < targetCngnMinor;
  let usdtSpentMinor = '0';
  let cngnToSend = targetCngnMinor;
  let fxTxHash: Hex | null = null;
  let payoutTxHash: Hex;
  let registryTxHash: Hex | null = null;
  let executionPath: 'altana_session' | 'tagged_eoa' = 'tagged_eoa';

  // Prefer Altana Smart Agentic Wallet session key when active & live
  const nowSec = Math.floor(Date.now() / 1000);
  const sessionKey =
    activeSession &&
    activeSession.status === 'active' &&
    activeSession.expiry > nowSec &&
    activeSession.serializedSession
      ? loadSessionPrivateKey(activeSession.id)
      : null;

  const registryAddress = getRegistryAddress();

  if (needsSwap) {
    const shortfallCngnMinor = targetCngnMinor - existingCngnBalance;
    const preview = await previewTextileSwap({
      sellToken: CELO_TOKENS.USDT.address,
      buyToken: CELO_TOKENS.CNGN.address,
      sellAmount: '1000000',
    });
    const ngnPerUsdt =
      preview.status === 'preview' && preview.buyAmount
        ? Number(BigInt(preview.buyAmount)) / 1e6
        : 1450;

    // Textile FX v2 firm RFQ minimum is 1,000,000 atomic units ($1.00 USDT)
    const estimatedUsdtMinor = BigInt(
      Math.max(
        1_000_000,
        Math.ceil(((Number(shortfallCngnMinor) / 1e6) / ngnPerUsdt) * 1.005 * 1_000_000),
      ),
    );

    // 1. Request firm Textile FX quote using EIP-712 TakerControl proof (keyless)
    const takerProof = await signTakerControlProof(account);
    const quote = await requestTextileFirmQuote({
      sellToken: CELO_TOKENS.USDT.address,
      buyToken: CELO_TOKENS.CNGN.address,
      sellAmount: estimatedUsdtMinor.toString(),
      taker: account.address,
      takerProof,
    });

    if (quote.status === 'no_quote' || !quote.transactions?.swap) {
      throw new Error(
        `Textile FX returned no executable firm quote for ${formatMinorUnits(estimatedUsdtMinor)} USD₮ -> cNGN (status: ${quote.status}).`,
      );
    }

    usdtSpentMinor = quote.sellAmount ?? estimatedUsdtMinor.toString();
    const swappedCngnMinor = BigInt(quote.buyAmount ?? shortfallCngnMinor.toString());
    const availableAfterSwap = existingCngnBalance + swappedCngnMinor;
    cngnToSend = availableAfterSwap < targetCngnMinor ? availableAfterSwap : targetCngnMinor;

    if (sessionKey && activeSession?.serializedSession) {
      executionPath = 'altana_session';
      const liveSession = restoreTillFXSession(
        activeSession.serializedSession,
        signerFromPrivateKey(sessionKey),
      );
      const swapTx = buildTaggedTextileSwapTx(quote, tag);
      const calls: { to: `0x${string}`; value?: bigint; data?: Hex }[] = [];

      // Ensure Permit2 approval if needed
      const allowance = await publicClient.readContract({
        address: CELO_TOKENS.USDT.address,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account.address, PERMIT2_ADDRESS],
      });
      if (allowance < BigInt(usdtSpentMinor)) {
        calls.push({
          to: CELO_TOKENS.USDT.address,
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: 'approve',
            args: [PERMIT2_ADDRESS, (1n << 256n) - 1n],
          }),
        });
      }

      // Textile FX USD₮ -> cNGN swap
      calls.push({ to: swapTx.to, value: swapTx.value, data: swapTx.data });

      // Deliver cNGN strictly to supplier's locked Confirmation-of-Payee address
      calls.push({
        to: CELO_TOKENS.CNGN.address,
        data: encodeFunctionData({
          abi: erc20Abi,
          functionName: 'transfer',
          args: [supplier.payoutAddress, cngnToSend],
        }),
      });

      const execResult = await executeWithTillFXSession({
        session: liveSession,
        calls,
      });
      const txHash = (execResult as { transactionHash?: Hex; hash?: Hex }).transactionHash ??
        (execResult as { hash?: Hex }).hash;
      if (!txHash) {
        throw new Error('Altana session execution succeeded without returning a transaction hash.');
      }
      fxTxHash = txHash;
      payoutTxHash = txHash;

      if (quote.id) {
        await submitTextileSwapHash(quote.id, fxTxHash).catch(() => undefined);
      }
    } else {
      // Tagged EOA execution path (carries ERC-8021 tag on every call)
      const walletClient = createTaggedWalletClient(pk, { attributionTag: tag });
      const swapRes = await executeTaggedTextileSwap({
        walletClient,
        sellToken: CELO_TOKENS.USDT.address,
        quote,
        attributionTag: tag,
      });
      fxTxHash = swapRes.txHash;

      // Transfer exact cNGN strictly to supplier's locked Confirmation-of-Payee address
      payoutTxHash = await walletClient.writeContract({
        address: CELO_TOKENS.CNGN.address,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [supplier.payoutAddress, cngnToSend],
      });
      await publicClient.waitForTransactionReceipt({ hash: payoutTxHash });
    }
  } else if (sessionKey && activeSession?.serializedSession) {
    // Treasury already holds enough cNGN: transfer directly via Altana session
    executionPath = 'altana_session';
    const liveSession = restoreTillFXSession(
      activeSession.serializedSession,
      signerFromPrivateKey(sessionKey),
    );
    const execResult = await executeWithTillFXSession({
      session: liveSession,
      calls: [
        {
          to: CELO_TOKENS.CNGN.address,
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: 'transfer',
            args: [supplier.payoutAddress, cngnToSend],
          }),
        },
      ],
    });
    const txHash = (execResult as { transactionHash?: Hex; hash?: Hex }).transactionHash ??
      (execResult as { hash?: Hex }).hash;
    if (!txHash) {
      throw new Error('Altana session cNGN payout succeeded without returning a transaction hash.');
    }
    payoutTxHash = txHash;
  } else {
    // Treasury already holds enough cNGN: transfer directly via ERC-8021-tagged EOA
    const walletClient = createTaggedWalletClient(pk, { attributionTag: tag });
    payoutTxHash = await walletClient.writeContract({
      address: CELO_TOKENS.CNGN.address,
      abi: erc20Abi,
      functionName: 'transfer',
      args: [supplier.payoutAddress, cngnToSend],
    });
    await publicClient.waitForTransactionReceipt({ hash: payoutTxHash });
  }

  // Record on-chain settlement audit receipt if TillFXRegistry is deployed & supplier anchored
  if (registryAddress && supplier.registryTxHash) {
    try {
      const walletClient = createTaggedWalletClient(pk, { attributionTag: tag });
      registryTxHash = await walletClient.writeContract({
        address: registryAddress,
        abi: tillFXRegistryAbi,
        functionName: 'recordSettlement',
        args: [
          shop.shopIdHash,
          idHash(bill.id),
          supplier.supplierIdHash,
          CELO_TOKENS.CNGN.address,
          cngnToSend,
          supplier.payoutAddress,
          fxTxHash ?? ZERO_BYTES32,
          2, // KIND_SUPPLIER_PAYOUT
        ],
      });
      await publicClient.waitForTransactionReceipt({ hash: registryTxHash });
    } catch {
      // Non-fatal: swap and cNGN payout already confirmed on Celo Mainnet
    }
  }

  if (fxTxHash) {
    recordProof({
      kind: 'textile_swap',
      label: `Converted ${formatMinorUnits(usdtSpentMinor)} USDT → ${formatMinorUnits(cngnToSend)} cNGN for ${supplier.name}`,
      txHash: fxTxHash,
      attributionTag: tag,
      amountLabel: `+₦${Number(formatMinorUnits(cngnToSend)).toLocaleString('en-NG', { maximumFractionDigits: 2 })} cNGN`,
    });
  }

  recordProof({
    kind: 'cngn_payout',
    label: `Paid ${supplier.name}`,
    txHash: payoutTxHash,
    attributionTag: tag,
    recipient: supplier.payoutAddress,
    amountLabel: `-₦${Number(formatMinorUnits(cngnToSend)).toLocaleString('en-NG', { maximumFractionDigits: 2 })} cNGN`,
  });

  return {
    usdtSpentMinor,
    cngnPaidMinor: cngnToSend.toString(),
    fxTxHash,
    payoutTxHash,
    registryTxHash,
    executionPath,
  };
}
