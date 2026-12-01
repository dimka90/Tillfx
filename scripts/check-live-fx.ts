import { CELO_TOKENS, formatMinorUnits } from '../web/src/lib/celo';
import { computeNgnPerUsdt, previewTextileSwap } from '../web/src/lib/textile-fx';

async function main() {
  console.log('Checking live Textile FX v2 corridors on Celo Mainnet (42220)...\n');

  const cngnToUsdt = await previewTextileSwap({
    sellToken: CELO_TOKENS.CNGN.address,
    buyToken: CELO_TOKENS.USDT.address,
    sellAmount: '1500000000', // 1,500 cNGN
  });
  console.log('cNGN -> USD₮ (1,500 cNGN):', cngnToUsdt.status);
  if (cngnToUsdt.buyAmount && cngnToUsdt.sellAmount) {
    console.log(`  Receives: ${formatMinorUnits(cngnToUsdt.buyAmount)} USD₮`);
    console.log(
      `  Implied rate: ₦${computeNgnPerUsdt({
        sellToken: CELO_TOKENS.CNGN.address,
        sellAmount: cngnToUsdt.sellAmount,
        buyAmount: cngnToUsdt.buyAmount,
      }).toFixed(2)} / USD₮`,
    );
  }

  const usdtToCngn = await previewTextileSwap({
    sellToken: CELO_TOKENS.USDT.address,
    buyToken: CELO_TOKENS.CNGN.address,
    sellAmount: '1000000', // 1 USD₮
  });
  console.log('\nUSD₮ -> cNGN (1 USD₮):', usdtToCngn.status);
  if (usdtToCngn.buyAmount && usdtToCngn.sellAmount) {
    console.log(`  Receives: ${formatMinorUnits(usdtToCngn.buyAmount)} cNGN`);
    console.log(
      `  Implied rate: ₦${computeNgnPerUsdt({
        sellToken: CELO_TOKENS.USDT.address,
        sellAmount: usdtToCngn.sellAmount,
        buyAmount: usdtToCngn.buyAmount,
      }).toFixed(2)} / USD₮`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
