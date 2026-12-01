import { existsSync } from 'node:fs';
import { resolve as resolveEnvPath } from 'node:path';
const _rootEnv = resolveEnvPath(import.meta.dirname, '../.env');
if (existsSync(_rootEnv)) process.loadEnvFile(_rootEnv);
import type { Hex } from 'viem';
import { createMerchantAltanaWallet } from '../web/src/lib/altana';

async function main() {
  const privateKey = process.env.AGENT_PRIVATE_KEY as Hex | undefined;
  if (!privateKey || !privateKey.startsWith('0x')) {
    throw new Error('Set AGENT_PRIVATE_KEY in .env before creating your Altana Smart Agentic Wallet.');
  }

  const { wallet, explorerUrl } = await createMerchantAltanaWallet(privateKey);
  console.log(`Altana Smart Agentic Wallet Address: ${wallet.address}`);
  console.log(`Altana Explorer: ${explorerUrl}`);
  console.log(`\nAdd to .env:\nALTANA_WALLET_ADDRESS=${wallet.address}\nNEXT_PUBLIC_ALTANA_WALLET_ADDRESS=${wallet.address}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
