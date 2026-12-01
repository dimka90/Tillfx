# TillFX

**Scam-proof multi-currency business checkout, USD₮ treasury, and AI supplier-pay agent on Celo Mainnet.**

Built for **Agents Open for Business** (Loops House · Celo Mainnet `42220`).

## What TillFX Does

1. **Unified Business Checkout (QR Till · Hosted Link · 2-Line `checkout.js` · `x402.celo.org`):**
   - Regular shoppers pay via **Direct Nigerian Bank Transfer** (Switch `celo:usdt` → lands as `USD₮` on Celo Mainnet) or **Celo wallets (`cNGN` / `USD₮`)**.
   - External AI agents pay the exact same checkout over HTTP `402` via Celo's hosted **x402 facilitator** (`x402.celo.org`) in `cNGN` or `USD₮`.
   - Incoming `cNGN` sales automatically convert to `USD₮` on **Textile FX** (ERC-8021 tagged) into the merchant's **Altana Smart Agentic Wallet**.
2. **5-Layer Scam-Proof Supplier Bill-Pay Agent:**
   - Verified local suppliers submit Naira bills through private bill links.
   - **Layer 1:** ERC-8004 on-chain agent identity (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`).
   - **Layer 2:** Untrusted-text AI parser (the LLM has **zero** money-moving tools).
   - **Layer 3:** Deterministic prompt-injection & anomaly detector.
   - **Layer 4:** On-chain **Confirmation of Payee** (`TillFXRegistry.sol`) — payout addresses come strictly from the on-chain registry, never from bill text.
   - **Layer 5:** **Altana Smart Agentic Wallet** session key enforcing on-chain spend cap, contract allowlist (`Textile LimitOrderReactor` + `USD₮`/`cNGN`), and expiry (revocable in 1 tx), plus *"ask owner above ₦X"* escalation.
   - Approved bills convert exact **`USD₮ → cNGN`** on **Textile FX** (ERC-8021 tagged) and settle `cNGN` straight to the supplier's independent Celo wallet.
3. **Direct Bank Cash-Out:** Merchants can off-ramp `USD₮` on Celo straight to a Nigerian bank account via Switch (`celo:usdt`).

## Celo Mainnet Contracts & Configuration

- **Network:** Celo Mainnet (`eip155:42220`)
- **Attribution Tag (ERC-8021):** `celo_5fd48c169d70`
- **USD₮:** `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e`
- **cNGN:** `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f`
- **Textile LimitOrderReactor:** `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3`
- **ERC-8004 Identity Registry:** `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- **TillFXRegistry (Confirmation of Payee):** _Pending Day 1 mainnet deployment_
- **TillFX ERC-8004 Agent ID:**  ([8004scan](https://8004scan.io/agent/42220/10199) · [tx](https://celoscan.io/tx/0x2bf89adce47d6739908b0fe7597a47215f1fd4498a9b3f50fc586904d21ac7ac))

## Local Setup

```bash
cp .env.example .env
# Fill in your local keys in .env (never commit .env!)
pnpm install
pnpm test:contracts
pnpm test
pnpm dev
```
