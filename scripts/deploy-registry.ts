import { existsSync, readFileSync } from 'node:fs';
import { resolve as resolveEnvPath } from 'node:path';
const _rootEnv = resolveEnvPath(import.meta.dirname, '../.env');
if (existsSync(_rootEnv)) process.loadEnvFile(_rootEnv);

import type { Hex } from 'viem';
import {
  celoscanAddressUrl,
  celoscanTxUrl,
  createCeloPublicClient,
  createTaggedWalletClient,
  parseGwei,
  requireAttributionTag,
  verifyTransactionTag,
} from '../web/src/lib/celo';

async function main() {
  const privateKey = process.env.AGENT_PRIVATE_KEY as Hex | undefined;
  if (!privateKey || !privateKey.startsWith('0x')) {
    throw new Error('Set AGENT_PRIVATE_KEY in .env before deploying TillFXRegistry.');
  }

  const tag = requireAttributionTag();
  const artifactPath = resolveEnvPath(
    import.meta.dirname,
    '../contracts/out/TillFXRegistry.sol/TillFXRegistry.json',
  );
  const artifact = JSON.parse(readFileSync(artifactPath, 'utf8')) as {
    abi: unknown[];
    bytecode: { object: Hex };
  };

  const walletClient = createTaggedWalletClient(privateKey, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const block = await publicClient.getBlock();
  const baseFee = block.baseFeePerGas ?? parseGwei('200');
  const maxPriorityFeePerGas = parseGwei('1');
  const maxFeePerGas = (baseFee * 110n) / 100n + maxPriorityFeePerGas;

  console.log(`Deploying TillFXRegistry on Celo Mainnet from ${walletClient.account.address}...`);
  console.log(`ERC-8021 Attribution Tag: ${tag}`);

  const hash = await walletClient.sendTransaction({
    data: artifact.bytecode.object,
    maxFeePerGas,
    maxPriorityFeePerGas,
  });

  console.log(`Deploy tx sent: ${celoscanTxUrl(hash)}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) {
    throw new Error('Deployment confirmed without a contractAddress.');
  }

  const decoded = await verifyTransactionTag(hash, publicClient);
  console.log(`TillFXRegistry deployed at: ${receipt.contractAddress}`);
  console.log(`Explorer: ${celoscanAddressUrl(receipt.contractAddress)}`);
  console.log(`Verified ERC-8021 tags on-chain:`, decoded?.codes ?? []);
  console.log(
    `\nAdd to .env:\nTILLFX_REGISTRY_ADDRESS=${receipt.contractAddress}\nNEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS=${receipt.contractAddress}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
