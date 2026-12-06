# TargetsFi

**Institutional execution, risk discipline, and quantitative orderflow intelligence for Phoenix CLOB on Solana Mainnet.**

| | |
| --- | --- |
| **Live app** | https://targetsfi-beta.vercel.app (Solana Mainnet-Beta Trading + Official Solana Attestation Service PDA) |
| **Phoenix Perps Program (Mainnet)** | [`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`](https://solscan.io/account/EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih) |
| **Flight BuilderState PDA (Mainnet)** | [`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`](https://solscan.io/account/91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve) (`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`) |
| **Solana Attestation Service (SAS)** | [`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`](https://solscan.io/account/22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG?cluster=devnet) (Official Solana Foundation Program) |
| **Source** | https://github.com/Abrahavv/targetsfi-beta |
| **License** | Apache-2.0 |

> ### `Mainnet-live on Phoenix CLOB · Rust WASM (<1ms) · 15/15 Rust tests + 38/38 JS/Fuzz/Concurrency/SAS tests passing · 0 Clippy & 0 Build warnings`
>
> TargetsFi is **100% native on Phoenix Trade Perps (`@ellipsis-labs/rise` + Phoenix Flight Builder)** and **Solana Attestation Service (`SAS`)**: zero custom smart contracts and zero protocol custody. Every transaction is compiled client-side, verified against a fail-closed **Program ID Allowlist Gate** (`assertTransactionSafety`), simulated via **Zero-Trust Helius RPC (`/api/rpc`)** protected by strict same-origin + `HttpOnly` HMAC session cookies (`POST /api/session`) + 1,000-user singleflight coalescing, and signed directly by the user's wallet (`Solflare`, `Phantom`, `Backpack`, or Wallet Standard).
>
> The quantitative risk engine (`crates/targetsfi-quant` + `crates/targetsfi-wasm`) runs locally in the browser in **WebAssembly (`<1ms`)** with **15 passing / 0 failing** unit tests and **0 `cargo clippy` warnings**. The JavaScript/Solana verification suite (`npm run verify`) runs **38 passing / 0 failing** tests — including **800+ fuzzed adversarial transactions/inputs**, a **1,000-concurrent-user singleflight proof** (`<300ms`, `1` upstream RPC call), **live Solana Attestation Service (`I-9`) PDA simulation & security tests**, and an automated **post-build bundle secret scanner** guaranteeing zero leaked RPC or API keys in `dist/assets/*.js`.
>
> **Honest Mainnet vs. Devnet boundary:** `/perp`, `/portfolio` (including Ghost Mode), `/delta`, `/liquidity-heatmap`, `/trading-journal`, `/targets-spot`, `/stonks`, and all 5 Rust WASM calculators operate on **live Solana Mainnet data and real transactions**. In `/agents` (**Phoenix Agent Auditor & SAS Registry**), on-chain wallet scoring reads **live Solana Mainnet Phoenix fills**, while composable **Attestation PDAs** anchor into Solana Foundation's official **Solana Attestation Service (`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`)** on **Solana Devnet** alongside instant **0-gas Ed25519 signed proofs**.

---

## For Judges: Verify in 60 Seconds

- **Live App (Mainnet):** https://targetsfi-beta.vercel.app
- **Mainnet Proof 1 (`/perp` 1-Tx Entry + OCO TP/SL):** [`5Uz5VqQA…EAQTCew`](https://solscan.io/tx/5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew)
- **Mainnet Proof 2 (`/delta` 1-Tx Dual-Leg Open + Atomic Close All):** [`31TfSXD8…V3crx`](https://solscan.io/tx/31TfSXD8mbYh8nWkrGe6oVkCU2GxnAwEGzSDcvSgGgFfJfPpikUNLkDwiPVeXksKh33BSxhMNdLZD7L1XCyV3crx) · [`2n5D1X21…4TUX9`](https://solscan.io/tx/2n5D1X21Xb2PUn8admCHfDtTPSmXNvKQwL3V5HBbbYraeKGcxTp4wmdegPMzzEbk2vcH3uThkveFtrtVuji4TUX9)
- **Devnet Proof 3 (`/agents` Official Solana Attestation Service PDA):** [`B6S8tHKg…LH9T`](https://solscan.io/account/B6S8tHKg7Zk2WqYCP79YNRkAS7GDRETCJCM49AXcLH9T?cluster=devnet)
- **Local Verification:** `npm run verify` (`vite build` + `38/38` JS/Solana tests) · `cargo test --workspace` (`15/15`) · `cargo clippy --workspace --all-targets` (`0` warnings)

### Before vs. After (Phoenix Native UI vs. TargetsFi Router)

| Metric | Phoenix Native UI | TargetsFi Atomic Router |
| :--- | :--- | :--- |
| **Bracket Execution (Entry + TP + SL)** | 3–4 separate wallet signatures | **1 Atomic V0 Transaction (`<= 1232B`)** |
| **Legging Risk** | Position can fill without Stop-Loss | **Zero** (atomic revert if any leg fails) |
| **Dual-Leg Stat-Arb (`/delta`)** | Manual leg-by-leg entry & close | **1-Tx Beta-Neutral Open + 1-Tx `Close All`** |
| **Daily Drawdown Protection** | None | **Fail-Closed Rust WASM Daily Loss Lock** |
| **Agent Reputation** | Unverified screenshots | **Official SAS Attestation PDA (Devnet) + Ed25519** |

---

## 1. What it is

**In one sentence:** TargetsFi turns Phoenix CLOB into an institutional trading desk that enforces your ROI targets and daily loss limits mathematically, exposes microstructure Phoenix's native UI hides (**HVN, Heavy Absorption, MBO DOM, multi-venue Binance + Hyperliquid + Phoenix liquidity**), executes complex brackets in **1 atomic transaction**, and audits traders and autonomous agents directly on-chain.

### Core Pillars (Priority Order: `/perp` → `/delta` → `/agents`)

1. **`/perp` — Institutional Perp Terminal (Solana Mainnet):** 1-tx atomic `ComputeBudget` + `ConditionalOrders` + Entry + native OCO TP/SL, Mon–Fri monthly ROI calendar, Rust WASM Daily Loss Lock, and live Orderflow (HVN, Heavy Absorption, CVD, OBI, MBO DOM).
2. **`/delta` — Atomic Dual-Leg Stat-Arb (Solana Mainnet):** 1-tx beta-neutral pair execution (`OLS Beta`, `OU Half-Life`, `Hurst < 0.50`, net-of-cost edge gate), `$1.00+` micro-margin sizing, 1-click `Close All Atomically` (`ReduceOnly`), and real-time `uPnL + Funding Accrued = Net PnL`.
3. **`/agents` — Phoenix Agent Auditor & Official SAS Registry (Mainnet Read + Solana Devnet SAS):**
   - **Protocol & Network:** Composable on-chain attestations on **Solana Devnet** using Solana Foundation's official **Solana Attestation Service (`SAS`)** (`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`).
   - **Deterministic Logic:** Reads live **Solana Mainnet** Phoenix CLOB fills & subaccount state → computes deterministic **Rust WASM Trust Score (`0–100`)** across 5 pillars (Profit Factor `25`, Win Rate `20`, Drawdown `25`, Margin Health `15`, Track Record `15`) → hashes metrics with **SHA-256** → serializes Borsh payload → executes atomic **Devnet `CreateCredential + CreateSchema + CreateAttestation / RefreshAttestation`** → decodes & verifies the **Attestation PDA** on-chain (plus 0-gas **Ed25519** signed proof option).
   - **Agent Trust Tiers:**
     - **Tier S — Elite / Institutional (`85–100`):** Very high risk-adjusted return, strict drawdown control, and consistency across market regimes.
     - **Tier A — Consistent (`60–84`):** Profitable, disciplined long-term strategy with moderate volatility or regime sensitivity.
     - **Tier B — Developing (`45–59`):** Capable of strong runs, but struggles in sideways/volatile markets with execution or risk-sizing gaps.
     - **Tier C — High Risk / Non-Viable (`0–44`):** Impulsive or over-leveraged trading without a defined plan and high account-blowup risk.

### Six capabilities Phoenix Native UI does not have

| Differentiator | What Phoenix Native UI gives you | What TargetsFi gives you |
| :--- | :--- | :--- |
| **1. ROI Targets Discipline & Monthly Calendar** | Raw order ticket; zero drawdown or overtrading protection | **Real Mon–Fri Monthly Trading Calendar** showing actual past-day Phoenix PnL/ROI (including yesterday), live today progress, compounded daily targets (`+5% / +10% / +15%`), plus fail-closed **Rust WASM Daily Loss Lock & Goal Lock** |
| **2. Institutional Orderflow (HVN · Heavy Absorption · MBO DOM)** | Standard price chart + basic L2 book | Live **High Volume Nodes (HVN)**, **Heavy Absorption** cluster detection (iceberg/whale fills absorbing aggressive flow), **5m/Session CVD**, **OBI**, and synchronized **MBO DOM** depth ladder |
| **3. Cross-Venue Liquidity Map (`/liquidity-heatmap`)** | Single-venue Phoenix book only | Aggregated **Binance + Hyperliquid + Phoenix** orderbook walls & 200-bin Rust WASM liquidation density pools with 1-click routing into `/perp` or `/delta` |
| **4. 1-Tx Atomic OCO Brackets & Dual-Leg Stat-Arb** | 3–4 separate transactions & wallet popups (leg-risk) | **1 Atomic V0 Transaction**: `ComputeBudget` + `ConditionalOrders` init + Entry + native **OCO TP/SL** (`/perp`), or **1-Tx Dual-Leg Beta-Neutral Pair** (`/delta`) with OLS Beta, OU Half-Life & Hurst filter (`H < 0.50`) |
| **5. Multi-Subaccount Portfolio + Ghost Mode + Paginated Journal** | Basic history list; no quant audit | Live **`/portfolio`** (`Value`, `Cum PnL`, `Daily PnL`, Margin Health, Exposure Breakdown, `?ghost=<WALLET>`) + cursor-paginated **`/trading-journal`** with TWAP closed-trade aggregation & exact VWAP reconstruction |
| **6. Phoenix Agent Auditor & Official SAS Registry (`/agents`)** | No agent trust scoring or composable proof | **0–100 Trust Score** (computed from live Mainnet Phoenix fills) + SHA-256 digest, **Verified Leaderboard**, **0-Gas Ed25519 Signed Proof**, and composable **Solana Attestation Service (`SAS`) PDA** (`22zoJMtd…4BdG` on **Solana Devnet**) |

### Complete Spot & Quantitative Toolset

| Module | Data Source & Engine | Key Capabilities |
| :--- | :--- | :--- |
| **`/targets-spot` — Targets Spot** ([`Targets.vue`](src/components/Targets.vue)) | **Tokens.xyz API v1** (`/api/tokens`) + **Rust WASM** (`wasm_evaluate_targets_portfolio`) | Multi-asset spot accumulation goals, live token search & pricing, `Current Holdings` / `Portfolio Target` / `Unrealized PnL` / `Overall Progress %` evaluation, sorting (progress/value/date), and JSON backup import/export |
| **`/stonks` — Target Stonks** ([`Stonks.vue`](src/components/Stonks.vue)) | **DexScreener Live Feed** (Solana tokens & mint lookup) | Market-cap exit-ladder planner across `1–6` target tranches, 5 strategy presets (`Single Target`, `Conservative`, `Balanced`, `Aggressive`, `Moonbag`), net payout after fees/slippage, moonbag %, **Liquidity Impact Guard**, and shareable plan URLs |
| **5 Deterministic Risk Calculators** ([`RiskTerminal.vue`](src/components/RiskTerminal.vue)) | **Rust WASM** (`crates/targetsfi-quant/src/calculators.rs`) | **Crypto Perp** (`/crypto-perp-calculator`, with 1-click `/perp` handoff), **Forex / FX** (`/forex-lot-calculator`, net of round-trip broker commissions), **CME / RWA Futures** (`/cme-futures-calculator`: `MNQ`, `MES`, `MGC`, `NQ`, `ES`, `GC`, `CL`), **Expected Value + Kelly + Loss-Streak Matrix** (`/expected-value-calculator`), and **Compound Interest** (`/compound-interest-calculator`, Chart.js + lazy `.xlsx` export) |

---

## 2. The problem, with sources

Active perpetuals traders and autonomous Solana agents fail for four structural reasons — not lack of leverage:

1. **Uncontrolled tilt & daily drawdown spirals:** Retail leveraged accounts overwhelmingly lose money due to overtrading and lack of hard daily stop limits (ESMA retail CFD/derivatives disclosures consistently report **74%–89%** of retail accounts lose money trading leveraged products). Native DEX UIs have zero built-in session target discipline or fail-closed daily drawdown lock.
2. **Multi-transaction legging risk on CLOBs:** Placing an entry, a take-profit ladder, and a conditional stop-loss on a native CLOB UI requires **3–4 separate wallet signatures**. In fast markets, partial fills or rejected follow-up txs leave positions naked without stop-loss protection.
3. **Microstructure blindness:** Standard candlestick charts hide where institutional liquidity actually sits. Without **HVN (High Volume Nodes)**, **Heavy Absorption**, **MBO DOM**, and cross-venue **Binance + Hyperliquid + Phoenix** liquidity maps, traders routinely enter directly into resting sell walls or stop-hunt pockets.
4. **Unverified agent & trader track records:** As autonomous trading agents proliferate on Solana, there is no standardized, tamper-resistant way to verify an agent's true risk-adjusted performance (Profit Factor, Drawdown against real equity, Margin Health) directly from Phoenix CLOB fills rather than cherry-picked screenshots.

---

## 3. How it works

```mermaid
flowchart TD
  A["Market Feeds<br/>Phoenix WS L2/MBO + Binance + Hyperliquid + Tokens.xyz"] --> B["Rust WASM Quant Engine (&lt;1ms)<br/>HVN · Absorption · VWAP Walk · OLS Beta · Hurst · RiskGate"]
  B --> C{"Fail-Closed Risk Gate<br/>Daily Loss Lock · Goal Lock · Staleness &lt;5s · Net-Edge &gt;0"}
  C -->|blocked| X["Execution Blocked<br/>Exact reason shown in UI"]
  C -->|passed| D["Atomic V0 Tx Compiler (@ellipsis-labs/rise)<br/>1-Tx OCO Bracket (/perp) or Dual-Leg Pair (/delta) + Flight 2bps"]
  D --> E["assertTransactionSafety Gate<br/>feePayer === User · Program ID Allowlist · SystemProgram Blocked"]
  E --> F["Zero-Trust Helius Proxy (/api/rpc)<br/>HttpOnly HMAC Session · 1k Singleflight · Pre-Flight Sim"]
  F --> G["Non-Custodial Wallet Sign (Solflare / Phantom / Backpack)<br/>Solana Mainnet-Beta · Phoenix Perps (EtrnLzgb...)"]
  G --> H["Post-Trade Verification &amp; Composable Reputation<br/>/portfolio (Ghost Mode) · /trading-journal · /agents Official SAS PDA (Devnet)"]
```

---

## 4. Live On-Chain Evidence & Proofs

Every address, PDA, and transaction below is verifiable directly on Solana Mainnet-Beta (and Devnet for SAS attestations):

| Item | On-Chain Address / Signature |
| --- | --- |
| **Phoenix Perps Program ID (Mainnet)** | [`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`](https://solscan.io/account/EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih) |
| **Phoenix Flight Program ID (Mainnet)** | [`F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W`](https://solscan.io/account/F1ightu9cujFYo34k9CabifLrJT8qzfDVM2Q7BqhJn2W) |
| **Solana Attestation Service (`SAS`) Program ID** | [`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`](https://solscan.io/account/22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG?cluster=devnet) |
| **Router & SAS Credential Authority** | [`332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt`](https://solscan.io/account/332xM3WW4ekckVhgLpRExdxoLw9byXgLtN8LNZVV4Uxt) |
| **Initialized Flight `BuilderStatePDA` (Mainnet)** | [`91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve`](https://solscan.io/account/91WXQNPPXqoqGgsZXAhcGT7oDoFFEZSxSgHHUrVhfdve) |
| **Fee Collector `TraderPDA` (Mainnet)** | [`CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A`](https://solscan.io/account/CqZNWXVN6uoJThG5eb1Ey8pZyhnCbQXXD99YpygUCf1A) |
| **TargetsFi SAS `Credential` / `Schema` PDAs (`TFX_AGENT_V1`)** | [`UqZSxRpzPRZFy889onSXduBYmXmAJUoKE3SHnYyDgnP`](https://solscan.io/account/UqZSxRpzPRZFy889onSXduBYmXmAJUoKE3SHnYyDgnP?cluster=devnet) · [`Ha3G7DqwhQpmoW98FNxgmRPEfL2nPicZjDKNV99kWeTd`](https://solscan.io/account/Ha3G7DqwhQpmoW98FNxgmRPEfL2nPicZjDKNV99kWeTd?cluster=devnet) |
| **Live Official SAS `Attestation` PDA (`G1ET…LegR`)** | [`B6S8tHKg7Zk2WqYCP79YNRkAS7GDRETCJCM49AXcLH9T`](https://solscan.io/account/B6S8tHKg7Zk2WqYCP79YNRkAS7GDRETCJCM49AXcLH9T?cluster=devnet) |
| **Live SAS 1-Tx Atomic `Credential + Schema + Attestation` TX** | [`3CACAXz118UbCVdcuNNTMiN8NUeDELCixctfgzvL262eHDTNpoXTRh2yPKBrYuym33FERHxuGCtS789aBh1BD8q`](https://solscan.io/tx/3CACAXz118UbCVdcuNNTMiN8NUeDELCixctfgzvL262eHDTNpoXTRh2yPKBrYuym33FERHxuGCtS789aBh1BD8q?cluster=devnet) |
| **Mainnet `SPY-PERP` Entry + Active OCO TP/SL** | [`5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew`](https://solscan.io/tx/5Uz5VqQAqBwkFmarphARyqDGZKxffXu9qaGznqa84kut4QQFRAf8KdXS7QxdwpWg7weKrhMsoAMPSz5u8EAQTCew) |
| **Mainnet `BTC-PERP` Atomic `ReduceOnly` Close** | [`477rkasL3MCXDvSxLwoHdcs8mEtJHqdJU9AYwrKS6s96YmEMsQqhh4qo2tKZRkyUwdFUpsogkyPhDMKTXu1tktE7`](https://solscan.io/tx/477rkasL3MCXDvSxLwoHdcs8mEtJHqdJU9AYwrKS6s96YmEMsQqhh4qo2tKZRkyUwdFUpsogkyPhDMKTXu1tktE7) |
| **Mainnet `BTC-PERP` Post-Only Maker Fill** | [`2fTpBHZeJ4ndvvNzNc5ofPRneUM5e5w48CCC1h53ao11X9fsvfJ3wZdfsqN7PtcXP9niLyPhZC84AYBWccEcp8mk`](https://solscan.io/tx/2fTpBHZeJ4ndvvNzNc5ofPRneUM5e5w48CCC1h53ao11X9fsvfJ3wZdfsqN7PtcXP9niLyPhZC84AYBWccEcp8mk) |
| **Mainnet `/delta` 1-Tx Atomic Dual-Leg Open (`HYPE` Long + `SOL` Short)** | [`31TfSXD8mbYh8nWkrGe6oVkCU2GxnAwEGzSDcvSgGgFfJfPpikUNLkDwiPVeXksKh33BSxhMNdLZD7L1XCyV3crx`](https://solscan.io/tx/31TfSXD8mbYh8nWkrGe6oVkCU2GxnAwEGzSDcvSgGgFfJfPpikUNLkDwiPVeXksKh33BSxhMNdLZD7L1XCyV3crx) |
| **Mainnet `/delta` 1-Tx Atomic `Close All` (`ReduceOnly`)** | [`2n5D1X21Xb2PUn8admCHfDtTPSmXNvKQwL3V5HBbbYraeKGcxTp4wmdegPMzzEbk2vcH3uThkveFtrtVuji4TUX9`](https://solscan.io/tx/2n5D1X21Xb2PUn8admCHfDtTPSmXNvKQwL3V5HBbbYraeKGcxTp4wmdegPMzzEbk2vcH3uThkveFtrtVuji4TUX9) |
| **Live Whale Ghost Mode Audit (`$2.3M+`)** | `/portfolio?ghost=G1ETRKzCnWB5Moa78Vph6pu5SZynbJQNW3a1y2xLegR` (`1,737` fills reconciled to `+$788,801` realized PnL) |

---

## 5. Built vs. Demo/Pilot vs. Roadmap

`●` = applies · `—` = not claimed. Nothing aspirational is ticked.

| Capability | Built & Tested | Demo / Pilot Scope | Roadmap | Status Today |
| :--- | :---: | :---: | :---: | :--- |
| **`/perp` Atomic 1-Tx Bracket + OCO TP/SL + Favorites + Click-to-Chart** | ● | — | — | ✅ Live on Mainnet; `P1`/`P4`/`P6` verified (`<= 1232B`) |
| **ROI Targets Discipline + Real Mon–Fri Monthly Calendar + Daily Loss Lock** | ● | — | — | ✅ Live in `TargetsPerp.vue` + Rust WASM `targetsfi-quant` |
| **Orderflow Microstructure: HVN, Heavy Absorption, CVD, OBI & MBO DOM** | ● | — | — | ✅ Live WS/L2 + Rust WASM `orderflow_chart.rs` |
| **`/liquidity-heatmap` Multi-Venue Map (Binance + Hyperliquid + Phoenix)** | ● | — | — | ✅ Live L2 walls + 200-bin Rust WASM liquidation density |
| **`/delta` 1-Tx Dual-Leg Stat-Arb + Hurst Filter + Net-of-Cost Gate + 1-Click Rebalance** | ● | — | — | ✅ Live on Mainnet; `P2`/`P7`/`P8` ($1 USDC micro-margin + dual-leg FOK/Maker/Close) + Rust `stat_arb.rs` verified |
| **`/portfolio` Multi-Subaccount Dashboard + Ghost Mode (`?ghost=`)** | ● | — | — | ✅ Live `1D`–`All` equity/PnL curves, margin health & 1-click close |
| **`/trading-journal` Paginated Phoenix V2 Sync + TWAP Closed-Trade Aggregation** | ● | — | — | ✅ Live cursor pagination (`<= 5,000` fills) + Rust WASM KPIs |
| **`/targets-spot`, `/stonks` & 5 Rust WASM Risk Calculators** | ● | — | — | ✅ Live (`Tokens.xyz` + `DexScreener` + `targetsfi-wasm` parity across all 5 calculators) |
| **Zero-Trust Helius Proxy (`/api/rpc`) + Session Gate + 1,000-User Singleflight** | ● | — | — | ✅ Strict same-origin + `HttpOnly` HMAC cookie (`/api/session`), 16-method allowlist, `1,000` concurrent calls → `1` upstream fetch |
| **`/agents` Phoenix Agent On-Chain Trust Scoring & Official SAS PDA** | ● (Mainnet audit + Official SAS Devnet PDA + Ed25519) | — | ● (Mainnet SAS Credential) | ✅ **Live Mainnet Phoenix audit + Official Solana Attestation Service (`22zoJMtd…4BdG`) PDA on Devnet + 0-Gas Ed25519 Proof** |
| **Custom On-Chain Smart Contracts / Custody Vaults** | — | — | — | ⛔ Intentionally omitted (100% official Phoenix & Solana Foundation SAS programs = zero custom contract risk) |

---

## 6. Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| **Quant & Risk Engine** | **Rust** (`crates/targetsfi-quant`, `crates/targetsfi-wasm`, `crates/targetsfi-api`) | Compiled to WebAssembly (`144 kB` gzip); **15/15** tests passing, **0** Clippy warnings |
| **CLOB & Attribution** | `@ellipsis-labs/rise` + Phoenix Flight Builder (`2 bps`) | Native `TraderPDA`, `ConditionalOrders` OCO, L2/MBO WebSockets |
| **Solana Execution** | `@solana/web3.js` v3 + Wallet Standard (Solflare, Phantom, Backpack) | V0 transactions, ALTs, dynamic CU (`×1.25`), dynamic p75 priority fees |
| **Zero-Trust Serverless** | Vercel Serverless Functions (`api/session.js`, `api/rpc.js`, `api/solana-rpc.js`, `api/tokens.js`, `api/wallet-pnl.js`, `api/helius-webhook.js`, `api/phoenix-snapshot.js`, `api/agents-leaderboard.js`) | Strict same-origin + `HttpOnly` HMAC cookie, singleflight/LRU cache, failover RPC, Neon HTTP SQL (`dbQuery`), `timingSafeEqual` |
| **On-Chain Attestation** | **Solana Attestation Service (`SAS`)** (`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`) | Official Solana Foundation Credential + Schema (`TFX_AGENT_V1`) + Attestation PDAs (1-Tx atomic V0) |
| **Frontend** | Vue 3, Pinia, Vue Router, Tailwind CSS, Chart.js, Vite + Slim PWA | Async modals, dynamic Phoenix SDK boot, split PDF/Excel chunks (`0` Vite build warnings) |

---

## 7. Repository Layout

```text
targetsfi-beta/
├── api/
│   ├── session.js              # Same-origin HttpOnly HMAC-SHA256 session handshake
│   ├── rpc.js                  # Zero-Trust Helius JSON-RPC proxy (16-method allowlist + singleflight/LRU + failover)
│   ├── solana-rpc.js           # Read-only SOL / SPL / Token-2022 balance proxy (singleflight + failover)
│   ├── tokens.js               # Hardened Tokens.xyz v1 proxy (GET + snapshot POST coalescing)
│   ├── wallet-pnl.js           # On-chain Solana/Phoenix Perps wallet auditor (singleflight/LRU)
│   ├── helius-webhook.js       # Constant-time authenticated Helius webhook indexer (batched SQL)
│   ├── phoenix-snapshot.js     # Cached singleflight proxy for Phoenix exchange snapshot (BigInt-safe)
│   ├── agents-leaderboard.js   # Shared /agents leaderboard persistence via Neon HTTP SQL (api/_lib/db.js)
│   └── _lib/                   # security.js (origin/HMAC/rate-limit), cache.js (LRU/singleflight), db.js
├── crates/
│   ├── targetsfi-quant/        # Core Rust math: orderbook VWAP, HVN/absorption, stat-arb, RiskGate, 5 calculators (15 tests)
│   ├── targetsfi-wasm/         # wasm-bindgen bindings compiled into src/core/wasm/
│   └── targetsfi-api/          # Optional Axum Rust daemon (/api/v1/agent/*)
├── src/
│   ├── components/
│   │   ├── Home.vue            # Split 50/50 Obsidian Hero + live SOL-PERP CLOB depth + NavIcon Bento
│   │   ├── TargetsPerp.vue     # /perp atomic OCO terminal + HVN/Absorption/MBO DOM + Mon-Fri Monthly Calendar
│   │   ├── PhoenixPortfolio.vue# /portfolio multi-subaccount dashboard + Ghost Mode (?ghost=)
│   │   ├── TargetBox.vue       # /delta atomic dual-leg stat-arb + Hurst & Net-Edge gate
│   │   ├── LiquidityHeatmap.vue# /liquidity-heatmap (Binance + Hyperliquid + Phoenix)
│   │   ├── TradingJournal.vue  # /trading-journal paginated Phoenix V2 sync + Rust WASM KPIs
│   │   ├── AgentAudit.vue      # /agents Phoenix Agent Auditor, Official SAS PDA Registry & Leaderboard
│   │   ├── Targets.vue         # /targets-spot accumulation tracker (Tokens.xyz + Rust WASM)
│   │   ├── Stonks.vue          # /stonks DexScreener MC exit-ladder planner + Liquidity Guard
│   │   └── RiskTerminal.vue    # 5 Rust WASM calculators (Perp, Forex, CME/RWA, EV/Kelly, Compound)
│   └── core/
│       ├── api/                # sessionGuard.js (singleflight HMAC cookie) & tokensXyzService.js
│       ├── domain/             # SolanaWalletService.js (assertTransactionSafety) & deepLinkSanitizer.js
│       ├── phoenix/            # PhoenixNativeService.js, PhoenixPairEngine.js & AgentAttestationService.js (SAS)
│       ├── rust/               # targetsfiBridge.js (WASM-first bridge)
│       └── wasm/               # Precompiled targetsfi_wasm_bg.wasm for zero-Rust Vercel builds
├── tests/
│   ├── agent-attestation.test.mjs  # I-9 Official SAS PDA derivation, Borsh round-trip & live Devnet sim
│   ├── api-hardening.test.mjs      # Strict origin, HMAC session, rate-limit, batch SQL & 1,000-user singleflight proof
│   ├── router-properties.test.mjs  # P1–P8 property-based fuzz & $1 micro-margin tests (800+ trials)
│   ├── summit-invariants.test.mjs  # /api/rpc allowlist, 365d window bounds, webhook & dist/ anti-leak scan
│   └── targetsfi.test.mjs          # Core router, proxy, and service integration tests
├── AUDIT_REPORT.md             # Source-grounded trust-boundary security audit report
├── PHOENIX_ROUTER_PROOFS.md    # Formal invariants (I-1..I-9) & resolved counterexamples
├── SECURITY.md                 # Non-custodial & server-secret isolation policy
└── public/llms.txt             # Machine-readable protocol specification for LLM agents
```

---

## 8. Local Setup & Reproducible Verification

```bash
# 1. Install dependencies
npm install

# 2. Configure server-only secrets (NEVER prefix secrets with VITE_)
cp .env.example .env

# 3. Run Rust workspace tests & Clippy lints (15/15 passing, 0 warnings)
cargo test --workspace
cargo clippy --workspace --all-targets

# 4. Run full production build (0 warnings) + 38 JS/Solana property, concurrency, SAS PDA & zero-secret tests
npm run verify

# 5. Start local dev server (proxies /api/rpc to Helius server-side)
npm run dev
```

---

## 9. What this repository will not do

- **No custody, no backend signers, no private keys:** TargetsFi never touches seed phrases or keypairs; funds live strictly inside the user's native Phoenix `TraderPDA`.
- **No secret keys in `VITE_*` or client bundles:** Verified automatically by the post-build `dist/assets/*.js` scanner in `npm run verify`.
- **No top-level `SystemProgram` transfers:** Unconditionally blocked by `assertTransactionSafety` before any wallet popup opens.
- **No Mainnet custody or fee charge on `/agents`:** Agent Trust Attestations use Solana Foundation's official **Solana Attestation Service (`22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG`)** on **Solana Devnet** (zero custom smart contracts, plus 0-gas Ed25519 signed proof option).
- **No financial advice or guaranteed returns:** Compounding calendars and quant indicators are deterministic risk-discipline tools, not yield promises.

---

## 10. How TargetsFi differs from what already exists

- **Phoenix Native UI** gives raw CLOB access, but requires 3–4 separate transactions for Entry + TP + SL, offers no HVN / Heavy Absorption / MBO DOM, no multi-venue liquidity map, no daily drawdown lock, and no monthly ROI calendar.
- **Jupiter Perps / Drift** run AMM/hybrid liquidity models without Phoenix's native on-chain CLOB + Flight Builder attribution, and lack cross-venue Binance + Hyperliquid + Phoenix liquidity walls and statistical pairs (`/delta`) with Hurst regime gating.
- **Hyperliquid** offers a fast L1 orderbook, but is off-Solana and provides neither non-custodial Solana wallet composability, client-side Rust WASM daily loss locks, nor composable **Solana Attestation Service (`SAS`)** agent reputation PDAs.

**Summary:** *Phoenix provides Solana's fastest on-chain CLOB; TargetsFi adds the institutional risk discipline, microstructure visibility (HVN · Heavy Absorption · MBO DOM · Binance/Hyperliquid/Phoenix liquidity), 1-tx atomic execution, and verifiable on-chain auditing that serious traders and autonomous agents need to survive and scale.*