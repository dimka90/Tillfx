import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Hex } from 'viem';
import {
  celoscanAddressUrl,
  celoscanTxUrl,
  createCeloPublicClient,
  createTaggedWalletClient,
  requireAttributionTag,
  verifyTransactionTag,
} from '../web/src/lib/celo';

async function main() {
  const privateKey = process.env.AGENT_PRIVATE_KEY as Hex | undefined;
  if (!privateKey || !privateKey.startsWith('0x')) {
    throw new Error('Set AGENT_PRIVATE_KEY in .env before deploying TillFXRegistry.');
  }

  const tag = requireAttributionTag();
  const artifactPath = resolve(
    process.cwd(),
    'contracts/out/TillFXRegistry.sol/TillFXRegistry.json',
  );
  const artifact = JSON.parse(readFileSync(artifactPath, 'utf8')) as {
    abi: unknown[];
    bytecode: { object: Hex };
  };

  const walletClient = createTaggedWalletClient(privateKey, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  console.log(`Deploying TillFXRegistry on Celo Mainnet from ${walletClient.account.address}...`);
  console.log(`ERC-8021 Attribution Tag: ${tag}`);

  const hash = await walletClient.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode.object,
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
  console.log(`\nAdd to .env:\nTILLFX_REGISTRY_ADDRESS=${receipt.contractAddress}\nNEXT_PUBLIC_TILLFX_REGISTRY_ADDRESS=${receipt.contractAddress}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
