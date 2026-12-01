import { formatEther, isAddress, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  CELO_TOKENS,
  createCeloPublicClient,
  createTaggedWalletClient,
  erc20Abi,
  formatMinorUnits,
  requireAttributionTag,
  tillFXRegistryAbi,
} from './celo';

export function getAgentPrivateKey(): Hex | null {
  const raw = process.env.AGENT_PRIVATE_KEY?.trim();
  if (!raw || !/^0x[0-9a-fA-F]{64}$/.test(raw)) return null;
  return raw as Hex;
}

export function getAgentAddress(): Address | null {
  const pk = getAgentPrivateKey();
  if (pk) return privateKeyToAccount(pk).address;
  const fallback = process.env.ALTANA_WALLET_ADDRESS?.trim();
  if (fallback && isAddress(fallback)) return fallback;
  return null;
}

export function getRegistryAddress(): Address | null {
  const raw =
    process.env.TILLFX_REGISTRY_ADDRESS?.trim() ??
    process.env.NEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS?.trim();
  if (!raw || !isAddress(raw)) return null;
  return raw;
}

export async function getWalletBalances(address: Address) {
  const client = createCeloPublicClient();
  const [celoWei, usdtMinor, cngnMinor, usdcMinor] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({
      address: CELO_TOKENS.USDT.address,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [address],
    }),
    client.readContract({
      address: CELO_TOKENS.CNGN.address,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [address],
    }),
    client.readContract({
      address: CELO_TOKENS.USDC.address,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [address],
    }),
  ]);

  return {
    address,
    celo: formatEther(celoWei),
    usdt: formatMinorUnits(usdtMinor, 6),
    usdtMinor: usdtMinor.toString(),
    cngn: formatMinorUnits(cngnMinor, 6),
    cngnMinor: cngnMinor.toString(),
    usdc: formatMinorUnits(usdcMinor, 6),
    usdcMinor: usdcMinor.toString(),
  };
}

/**
 * Registers a shop on TillFXRegistry (Celo Mainnet) with ERC-8021 attribution when deployed & funded.
 * Returns null if the registry contract or agent key is not yet configured.
 */
export async function registerShopOnChain(params: {
  shopIdHash: Hex;
  name: string;
  payoutAddress: Address;
  treasuryWallet: Address;
  agentWallet: Address;
}): Promise<{ txHash: Hex; tag: string } | null> {
  const pk = getAgentPrivateKey();
  const registry = getRegistryAddress();
  if (!pk || !registry) return null;

  const tag = requireAttributionTag();
  const wallet = createTaggedWalletClient(pk, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const txHash = await wallet.writeContract({
    address: registry,
    abi: tillFXRegistryAbi,
    functionName: 'registerShop',
    args: [
      params.shopIdHash,
      params.name,
      params.payoutAddress,
      params.treasuryWallet,
      params.agentWallet,
    ],
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return { txHash, tag };
}

export async function registerSupplierOnChain(params: {
  shopIdHash: Hex;
  supplierIdHash: Hex;
  name: string;
  payoutAddress: Address;
  maxAutoPayMinor: bigint;
}): Promise<{ txHash: Hex; tag: string } | null> {
  const pk = getAgentPrivateKey();
  const registry = getRegistryAddress();
  if (!pk || !registry) return null;

  const tag = requireAttributionTag();
  const wallet = createTaggedWalletClient(pk, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const txHash = await wallet.writeContract({
    address: registry,
    abi: tillFXRegistryAbi,
    functionName: 'registerSupplier',
    args: [
      params.shopIdHash,
      params.supplierIdHash,
      params.name,
      params.payoutAddress,
      params.maxAutoPayMinor,
    ],
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return { txHash, tag };
}

export async function setShopPausedOnChain(
  shopIdHash: Hex,
  paused: boolean,
): Promise<{ txHash: Hex; tag: string } | null> {
  const pk = getAgentPrivateKey();
  const registry = getRegistryAddress();
  if (!pk || !registry) return null;

  const tag = requireAttributionTag();
  const wallet = createTaggedWalletClient(pk, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const txHash = await wallet.writeContract({
    address: registry,
    abi: tillFXRegistryAbi,
    functionName: 'setShopPaused',
    args: [shopIdHash, paused],
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return { txHash, tag };
}

export async function setSupplierActiveOnChain(
  shopIdHash: Hex,
  supplierIdHash: Hex,
  active: boolean,
): Promise<{ txHash: Hex; tag: string } | null> {
  const pk = getAgentPrivateKey();
  const registry = getRegistryAddress();
  if (!pk || !registry) return null;

  const tag = requireAttributionTag();
  const wallet = createTaggedWalletClient(pk, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const txHash = await wallet.writeContract({
    address: registry,
    abi: tillFXRegistryAbi,
    functionName: 'setSupplierActive',
    args: [shopIdHash, supplierIdHash, active],
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return { txHash, tag };
}
