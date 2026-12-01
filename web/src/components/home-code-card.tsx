'use client';

import { useState } from 'react';

const X402_SNIPPET = `GET /api/x402/pay/ord_7f2a1c90
Accept: application/json

← HTTP/1.1 402 Payment Required
{
  "x402Version": 2,
  "network": "eip155:42220",
  "accepts": [
    {
      "asset": "cNGN (Permit2)",
      "amount": "15000000000",
      "payTo": "0xc2eC...4C1d"
    },
    {
      "asset": "USD₮ (EIP-3009)",
      "amount": "10342790",
      "payTo": "0xc2eC...4C1d"
    }
  ]
}

// Settled via api.x402.celo.org · ERC-8021 tagged`;

const EMBED_SNIPPET = `<!-- Drop 2 lines on any storefront -->
<script src="https://tillfx.app/checkout.js"></script>

<button onclick="TillFX.checkout({
  shop: 'demo-roasters',
  amountNgn: 1500,
  description: 'Mambilla Single-Origin Coffee',
  onSuccess: (order) => {
    console.log('Verified on Celo:', order.txHash);
  }
})">
  Pay ₦1,500 with TillFX
</button>

// Opens Bank NGN (Switch) + cNGN/USD₮ + x402 modal`;

export function HomeCodeCard() {
  const [tab, setTab] = useState<'x402' | 'embed'>('x402');

  return (
    <div className="overflow-hidden rounded-[24px] bg-[#111514] text-white shadow-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
        </div>
        <span className="font-mono text-[11px] text-white/50">TillFX · Celo Mainnet</span>
        <div className="w-10" />
      </div>

      <div className="flex gap-1 border-b border-white/10 px-4 pt-2.5 text-xs">
        <button
          type="button"
          onClick={() => setTab('x402')}
          className={`cursor-pointer rounded-t-lg px-3.5 py-2 font-medium transition-colors ${
            tab === 'x402'
              ? 'border-b-2 border-[var(--mint)] text-white'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Agent x402
        </button>
        <button
          type="button"
          onClick={() => setTab('embed')}
          className={`cursor-pointer rounded-t-lg px-3.5 py-2 font-medium transition-colors ${
            tab === 'embed'
              ? 'border-b-2 border-[var(--mint)] text-white'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Merchant checkout.js
        </button>
      </div>

      <pre className="overflow-x-auto p-6 font-mono text-[12px] leading-relaxed text-[#c6e8d9]">
        {tab === 'x402' ? X402_SNIPPET : EMBED_SNIPPET}
      </pre>
    </div>
  );
}
