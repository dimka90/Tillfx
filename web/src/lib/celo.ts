import {
  fromDataSuffix,
  toDataSuffix,
  verifyTx,
  withAttribution,
} from '@celo/attribution-tags';
import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  parseAbi,
  stringToHex,
  type Address,
  type Hex,

} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { celo } from 'viem/chains';

/** Celo Mainnet (CAIP-2: eip155:42220) canonical addresses */
export const CELO_CHAIN_ID = 42220 as const;
export const CELO_CAIP2 = 'eip155:42220' as const;
export const CELO_EXPLORER_URL = 'https://celoscan.io';

export const CELO_TOKENS = {
  USDT: {
    symbol: 'USDT',
    displaySymbol: 'USD₮',
    address: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e' as Address,
    decimals: 6,
  },
  CNGN: {
    symbol: 'CNGN',
    displaySymbol: 'cNGN',
    address: '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f' as Address,
    decimals: 6,
  },
  USDC: {
    symbol: 'USDC',
    displaySymbol: 'USDC',
    address: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C' as Address,
    decimals: 6,
  },
} as const;

export const TEXTILE_LIMIT_ORDER_REACTOR =
  '0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3' as Address;
export const PERMIT2_ADDRESS =
  '0x000000000022D473030F116dDEE9F6B43aC78BA3' as Address;
export const ERC8004_IDENTITY_REGISTRY =
  '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' as Address;
export const ERC8004_REPUTATION_REGISTRY =
  '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63' as Address;
export const SELF_AGENT_REGISTRY =
  '0xaC3DF9ABf80d0F5c020C06B04Cced27763355944' as Address;

export const erc20Abi = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]);

export const erc8004IdentityAbi = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'function setAgentURI(uint256 agentId, string newURI)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]);

export const tillFXRegistryAbi = parseAbi([
  'function KIND_CUSTOMER_CHECKOUT() view returns (uint8)',
  'function KIND_SUPPLIER_PAYOUT() view returns (uint8)',
  'function KIND_TREASURY_SWEEP() view returns (uint8)',
  'function registerShop(bytes32 shopId, string name, address payoutAddress, address treasuryWallet, address agentWallet)',
  'function updateShopPayout(bytes32 shopId, address newPayoutAddress)',
  'function updateShopTreasury(bytes32 shopId, address newTreasuryWallet)',
  'function updateShopAgent(bytes32 shopId, address newAgentWallet)',
  'function setShopPaused(bytes32 shopId, bool paused)',
  'function registerSupplier(bytes32 shopId, bytes32 supplierId, string name, address payoutAddress, uint256 maxAutoPayMinor)',
  'function updateSupplier(bytes32 shopId, bytes32 supplierId, address newPayoutAddress, uint256 newMaxAutoPayMinor)',
  'function setSupplierActive(bytes32 shopId, bytes32 supplierId, bool active)',
  'function verifyShopPayee(bytes32 shopId, address candidateAddress) view returns (bool valid, string name, bool paused)',
  'function verifySupplierPayee(bytes32 shopId, bytes32 supplierId, address candidateAddress, uint256 amountMinor) view returns (bool valid, bool needsOwnerApproval, string supplierName, address lockedPayoutAddress)',
  'function recordSettlement(bytes32 shopId, bytes32 refId, bytes32 supplierId, address token, uint256 amountMinor, address recipient, bytes32 fxTxHash, uint8 kind)',
  'event ShopRegistered(bytes32 indexed shopId, address indexed owner, address payoutAddress, address treasuryWallet, address agentWallet, string name)',
  'event SupplierRegistered(bytes32 indexed shopId, bytes32 indexed supplierId, address indexed payoutAddress, uint256 maxAutoPayMinor, string name)',
  'event SettlementRecorded(bytes32 indexed shopId, bytes32 indexed refId, bytes32 indexed supplierId, address token, uint256 amountMinor, address recipient, bytes32 fxTxHash, uint8 kind)',
]);

/**
 * Returns the Loops House ERC-8021 attribution tag and fails fast if missing.
 * Every Celo Mainnet transaction must carry this tag — untagged txs can never be credited later.
 */
export function requireAttributionTag(override?: string): string {
  const tag = (
    override ??
    process.env.CELO_ATTRIBUTION_TAG ??
    process.env.NEXT_PUBLIC_CELO_ATTRIBUTION_TAG ??
    ''
  ).trim();
  if (!tag || !/^celo_[0-9a-f]{8,}$/i.test(tag)) {
    throw new Error(
      `Missing or invalid CELO_ATTRIBUTION_TAG ("${tag}"). Set your Loops House ERC-8021 tag before sending any Celo Mainnet transaction.`,
    );
  }
  return tag;
}

export function getCeloRpcUrl(): string {
  return (
    process.env.CELO_RPC_URL ??
    process.env.NEXT_PUBLIC_CELO_RPC_URL ??
    'https://forno.celo.org'
  );
}

export function createCeloPublicClient(rpcUrl = getCeloRpcUrl()) {
  return createPublicClient({
    chain: celo,
    transport: http(rpcUrl),
  });
}

/**
 * Creates a viem wallet client on Celo Mainnet permanently wrapped with ERC-8021 attribution.
 */
export function createTaggedWalletClient(
  privateKey: Hex,
  options?: { rpcUrl?: string; attributionTag?: string },
) {
  const tag = requireAttributionTag(options?.attributionTag);
  const account = privateKeyToAccount(privateKey);
  return createWalletClient({
    account,
    chain: celo,
    transport: http(options?.rpcUrl ?? getCeloRpcUrl()),
  }).extend(withAttribution(tag));
}

/**
 * Appends the ERC-8021 attribution suffix to raw calldata (e.g., Textile FX transactions.swap.data).
 * Avoids double-tagging if calldata already carries the same tag.
 */
export function appendAttributionTag(calldata: Hex, attributionTag?: string): Hex {
  const tag = requireAttributionTag(attributionTag);
  const existing = fromDataSuffix(calldata);
  if (existing?.codes.includes(tag)) {
    return calldata;
  }
  const suffix = toDataSuffix(tag);
  return `${calldata}${suffix.slice(2)}` as Hex;
}

/**
 * Reads back and decodes the ERC-8021 attribution tag from a mined Celo Mainnet transaction.
 */
export async function verifyTransactionTag(
  hash: Hex,
  client = createCeloPublicClient(),
) {
  return verifyTx({ client, hash });
}

export function idHash(slug: string): Hex {
  return keccak256(stringToHex(slug.trim().toLowerCase()));
}

export function celoscanTxUrl(hash: string): string {
  return `${CELO_EXPLORER_URL}/tx/${hash}`;
}

export function celoscanAddressUrl(address: string): string {
  return `${CELO_EXPLORER_URL}/address/${address}`;
}

export function formatMinorUnits(amountMinor: bigint | string, decimals = 6): string {
  const raw = typeof amountMinor === 'string' ? BigInt(amountMinor) : amountMinor;
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole.toString()}${frac ? `.${frac}` : ''}`;
}

export { decodeEventLog, parseGwei } from 'viem';
