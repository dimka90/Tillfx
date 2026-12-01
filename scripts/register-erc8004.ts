import { existsSync } from 'node:fs';
import { resolve as resolveEnvPath } from 'node:path';
const _rootEnv = resolveEnvPath(import.meta.dirname, '../.env');
if (existsSync(_rootEnv)) process.loadEnvFile(_rootEnv);

import type { Hex } from 'viem';
import {
  celoscanTxUrl,
  decodeEventLog,
  parseGwei,
  createCeloPublicClient,
  createTaggedWalletClient,
  ERC8004_IDENTITY_REGISTRY,
  erc8004IdentityAbi,
  requireAttributionTag,
  verifyTransactionTag,
} from '../web/src/lib/celo';

async function main() {
  const privateKey = process.env.AGENT_PRIVATE_KEY as Hex | undefined;
  if (!privateKey || !privateKey.startsWith('0x')) {
    throw new Error('Set AGENT_PRIVATE_KEY in .env before registering on ERC-8004.');
  }

  const tag = requireAttributionTag();
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? 'https://github.com/dimka90/Tillfx'
  ).replace(/\/+$/, '');
  const agentURI = `${appUrl}/api/agent-card`;

  const walletClient = createTaggedWalletClient(privateKey, { attributionTag: tag });
  const publicClient = createCeloPublicClient();

  const block = await publicClient.getBlock();
  const baseFee = block.baseFeePerGas ?? parseGwei('200');
  const maxPriorityFeePerGas = parseGwei('1');
  const maxFeePerGas = (baseFee * 115n) / 100n + maxPriorityFeePerGas;

  console.log(`Registering TillFX agent on Celo Mainnet ERC-8004...`);
  console.log(`Owner wallet: ${walletClient.account.address}`);
  console.log(`Agent URI:    ${agentURI}`);
  console.log(`Tag:          ${tag}`);

  const hash = await walletClient.writeContract({
    address: ERC8004_IDENTITY_REGISTRY,
    abi: erc8004IdentityAbi,
    functionName: 'register',
    args: [agentURI],
    maxFeePerGas,
    maxPriorityFeePerGas,
  });

  console.log(`Registration tx sent: ${celoscanTxUrl(hash)}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });

  let agentId: bigint | null = null;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== ERC8004_IDENTITY_REGISTRY.toLowerCase()) continue;
    try {
      const parsed = decodeEventLog({
        abi: erc8004IdentityAbi,
        data: log.data,
        topics: log.topics,
      });
      if (parsed.eventName === 'Registered') {
        agentId = parsed.args.agentId;
      }
    } catch {
      // Ignore unrelated ERC-721 Transfer events
    }
  }

  const decoded = await verifyTransactionTag(hash, publicClient);
  console.log(`Verified ERC-8021 tags:`, decoded?.codes ?? []);
  console.log(`ERC-8004 Agent ID: ${agentId?.toString() ?? 'check tx logs on 8004scan.io'}`);
  if (agentId !== null) {
    console.log(`8004scan: https://8004scan.io/agent/42220/${agentId.toString()}`);
    console.log(
      `\nAdd to .env:\nERC8004_AGENT_ID=${agentId.toString()}\nNEXT_PUBLIC_ERC8004_AGENT_ID=${agentId.toString()}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
