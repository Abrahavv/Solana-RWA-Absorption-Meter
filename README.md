# Solana RWA Absorption Meter

**Real-time editorial analytics and embeddable media engine measuring how much traditional stock, ETF, and commodity liquidity Solana absorbs onchain across all SPL issuers.**

| | |
| --- | --- |
| **Live App** | https://srwaabs.vercel.app |
| **Track** | Long Tail: Analytics, Data & Media with CoinGecko Data |
| **Built by** | **TargetsFi** ([`@targetsfi`](https://x.com/targetsfi)) |
| **Coverage** | **270 Cataloged RWAs (`269` live passing the `>=$1K` gate)** · **501 Verified Solana SPL Mints** (`~227` live active mints with volume, liquidity, or market cap `> $0`) vs. **~1,100+ Global CoinGecko RWAs** (`100%` of **Backpack Securities (78/78)** + `xStocks`, `Ondo`, `PreStocks`, `Securitize`, `Remora`, `Tether Gold`, `PAX Gold`) |
| **Architecture** | **Zero-Dependency Runtime** (`0` npm packages, pure Node 18+ ESM + Vanilla HTML/CSS/SVG + Vercel Functions) |
| **Data Attribution** | [**Data powered by CoinGecko API**](https://www.coingecko.com/en/api) (Analyst / Pro v3 + Onchain Solana) |
| **License** | [Apache-2.0](LICENSE) |

> ### `0 Dependencies · 270 Cataloged RWAs (269 Live) / 501 SPL Mints vs ~1,100+ Global CoinGecko RWAs · 100% Live CoinGecko API + Solana Mainnet RPC · 16/16 Verification Tests Passing`
>
> **Solana RWA Absorption Meter** answers the most important institutional question in tokenized real-world assets in 3 seconds: *how much of the world's real-world asset liquidity is actually migrating to Solana DEX pools vs. sitting as illiquid paper across other chains?*
>
> Instead of tracking a single issuer, the server-side deterministic engine ([`lib/engine.mjs`](lib/engine.mjs)) aggregates **every verified Solana SPL issuer** per asset (`xStocks` + `Backpack Securities` + `Ondo` + `PreStocks` + `Securitize` + `Remora` + `Tether Gold XAUt0` + `PAX Gold` + `Matrixdock` + `DGLD`) in 30-mint batches protected by **singleflight coalescing**, **exponential 429 backoff**, **stale-if-error fail-closed caching**, **active-liquidity gating (`>=$1,000`)**, and **true circulating market-cap reconciliation** (`min(SPL_Supply × Ref_Price, Circulating_Mcap)`). Every finding is instantly distributable via live `/api/card.svg` newsletter embeds (`<img>` for Substack/Beehiiv/GitHub) and 1-click **PNG clipboard copy** for X.

![Solana RWA Absorption Meter — Live Terminal & True-Scale Microscope Waffle](public/screenshots/hero-overview.png)

![Solana RWA Capital Flow Sankey — SPL Issuers to Asset Classes](public/screenshots/sankey-flow.png)

| Live Global Index Card (`/api/card.svg`) | Live Single-Asset Card (`/api/card.svg?asset=nvidia`) |
| :---: | :---: |
| ![Global Card](public/screenshots/card-global.png) | ![NVDA Card](public/screenshots/card-nvda.png) |

---

## For Judges: Verify in 60 Seconds

- **Live Production App:** https://srwaabs.vercel.app
- **Live JSON API (5-min Edge Cache):** https://srwaabs.vercel.app/api/rwa
- **Live Embeddable SVG Cards:** https://srwaabs.vercel.app/api/card.svg · https://srwaabs.vercel.app/api/card.svg?asset=nvidia

```bash
# 1. Configure your CoinGecko Analyst/Pro API key (never exposed to browser)
cp .env.example .env

# 2. Run the 16-check automated verification suite (BigInt cent parity, singleflight, 32-byte Base58 + Solana RPC, HTTP 405/400/404/414/no-store, zero-unsafe-inline CSP, XSS, anti-leak)
node tests/verify.mjs

# 3. Launch the zero-dependency local server (no npm install needed)
node server.mjs
# Open http://localhost:3000
```

### Before vs. After (Builder Kit Recipe vs. Solana RWA Absorption Meter)

Built from scratch during **Long Tail Hackathon (Dec 1–14, 2026)** — not a reskinned `rwa-analytics` recipe:

| Dimension | Generic RWA Dashboards / Starter Recipes | Solana RWA Absorption Meter |
| :--- | :--- | :--- |
| **Issuer Coverage** | Single issuer or fragmented ticker pages | **Multi-issuer aggregation** (`100%` Backpack Securities `78/78` + `xStocks` + `Ondo` + `PreStocks` + `Securitize` + `Remora` + `Tether/Paxos`) across **270 cataloged RWAs (`269` live) / 501 SPL mints** |
| **Circulating vs. Pre-Minted FDV** | Confuses pre-minted vault FDV with circulating supply | Reconciles **`min(SPL Supply × Onchain Price, Circulating Mcap)`** + **Real DEX Pool Reserves (`>=$1,000` gate)** |
| **Media Distribution** | Static screenshots or blocked `<iframe>` | Live **`/api/card.svg`** (`<img>` for Substack/Newsletters) + **Live Media Studio PNG copy for X (`Ctrl+V`)** |
| **Macro Context** | Unsourced guesses or 15-column tables | **3-Stage Capital Cascade** (`~$900T` World Assets Est. via [Savills](https://www.savills.com/impacts/market-trends/the-total-value-of-global-real-estate.html) & [McKinsey Global Institute](https://www.mckinsey.com/mgi/our-research/the-rise-and-rise-of-the-global-balance-sheet) → `~1,100+` Global RWAs → `269` live Solana RWAs) + **Pure-SVG Capital Flow Sankey** + **Editorial Verdict** + **Volume Thermometer** |
| **Performance & Security** | Client-side API proxies or heavy JS bundles | **0 npm dependencies**, **0 KB chart libs**, strict zero-`unsafe-inline` CSP, `Cache-Control: no-store` on errors, `405/400/404/414` hardening, `16/16` automated tests |

---

## 1. What It Is

**In one sentence:** An institutional data-journalism terminal that measures Solana's real share of tokenized stocks, ETFs, and commodities — and turns every live metric into an embeddable visual card for X, Substack, and research reports.

### Core Capabilities

1. **3-Card Live Solana RWA Pulse Strip:** Adapts automatically to the active mode — **`24H Flow`** shows **24h DEX Volume + 7D Basket Trajectory**, **Top Momentum (24h)**, and **Most Active on Solana**; **`All-Time Mcap`** shows **Circulating Mcap by Issuer**, **Highest Solana Share (All-Time)**, and **Largest Solana RWA Mcap**. Click any ticker to jump directly to its multi-issuer breakdown.
2. **Dual-Mode Absorption Index (`24H Flow` vs. `All-Time Mcap`):** Switch seamlessly between 24-hour Solana DEX volume capture and cumulative Solana circulating onchain market-cap share.
3. **3-Stage Capital Migration Microscope:** Compares **`01 · World Real & Financial Assets (~$900T Est. TAM — Savills & McKinsey Global Institute)`** (`#F5E727`) → **`02 · Global Tokenized RWAs`** (`~1,100+` RWAs live from CoinGecko across all chains, highlighting `#14F195` Solana RWAs vs `#38bdf8` other chains) → **`03 · RWA in Solana`** (`269` live RWAs · active SPL mints / `501` cataloged in full `#14F195` green with live Solana share). Zero hardcoded CoinGecko scores.
4. **Pure-SVG Capital Flow Sankey (`SPL Issuers → Solana Onchain → Asset Classes`):** Full-width cubic-Bézier Sankey diagram with 3-KPI strip mapping live Solana volume/market cap from SPL issuers (`Backpack`, `xStocks`, `PreStocks`, `Ondo`, `Tether`, `Paxos`) through total Solana onchain flow into asset classes (`Equities & Pre-IPO`, `ETFs & Indices`, `Commodities`) — synced to both `24H Flow` and `All-Time Mcap` modes with `0 KB` chart libraries.
5. **Editorial Verdict + Multi-Issuer Breakdown & Expandable Rows:** Deterministic daily headline (adapting to `24H Flow` and `All-Time Mcap`), live Solana issuer share chart, `Solana-Native` tagging for Solana-only issuers, and clickable table rows to inspect every individual SPL mint and DEX pool.
6. **Interactive Absorption Chart & Daily Volume Thermometer:** Top-15 absorption/market-cap bar chart (click any bar to jump to and expand that asset) + logarithmic `$0–$100M/day` Solana RWA DEX volume thermometer (`COLD` / `WARMING` / `HEATING UP` / `BREAKOUT`).
7. **Live Media Studio (`/api/card.svg` + 1-Click PNG):** Global and per-asset (`?asset=nvidia&mode=stock`) server-rendered `1200×630` SVG cards with official CoinGecko attribution, plus an interactive preview modal with synchronous `ClipboardItem` PNG copy for X (`Ctrl+V`).

---

## 2. The Problem, With Sources

1. **Fragmented multi-issuer liquidity on Solana:** Tokenized equities on Solana are split across multiple SPL issuers (e.g., `AAPL` trades as `AAPLx` via xStocks, `AAPL` via Backpack Securities `AAPLEDt8…LnB8`, and `AAPLon` via Ondo). Looking at a single mint undercounts Solana's true liquidity and volume.
2. **Paper issuance vs. real DEX depth:** Many tokenized RWAs report tens of millions in authorized FDV while holding minimal real DEX pool liquidity. Comparing **DEX pool reserves** against **reconciled circulating market cap** separates liquid onchain markets from illiquid wrappers.
3. **Newsletters and X block `<iframe>`:** Financial media creators on Substack, Beehiiv, and X cannot embed interactive dashboards. Server-rendered live SVG cards (`<img src=".../api/card.svg?asset=nvidia" />`) and 1-click PNG export solve native distribution.

---

## 3. How It Works

```mermaid
flowchart TD
  A["CoinGecko Pro API<br/>GET /rwas/markets?per_page=250&amp;page=1..6&amp;sparkline=true + /rwas/list"] --> C["lib/engine.mjs<br/>Singleflight · 429 Backoff · Fail-Closed 5-min Cache"]
  B["CoinGecko Onchain Solana<br/>GET /onchain/networks/solana/tokens/multi/{mints} (batched 30/call)"] --> C
  C --> D["Deterministic Reconciliation<br/>Circulating Mcap (&gt;=$1K Liq Gate) · 3-Stage Waffle · Issuer Breakdown · Verdict"]
  D --> E["GET /api/rwa (JSON)<br/>405 Guard · Cache-Control: s-maxage=300"]
  D --> F["GET /api/card.svg (?asset=&amp;mode=)<br/>400/404 Validation · 1200x630 Vector Card"]
  E --> G["public/index.html + app.js<br/>Aevo Obsidian UI · Strict CSP · Escaped DOM · Media Studio PNG"]
```

---

## 4. How CoinGecko API is Used

All CoinGecko requests execute **strictly server-side** in [`lib/engine.mjs`](lib/engine.mjs) using `x-cg-pro-api-key` from `.env` / Vercel Environment Variables (the browser never sees `COINGECKO_API_KEY`):

| Endpoint | Purpose |
| :--- | :--- |
| `GET /rwas/markets?per_page=250&page=1..6&sparkline=true` | Queries **100% of CoinGecko's Global RWA Universe** (~1,100 RWAs across all chains) for global tokenized prices, 24h deltas, market caps, 24h volumes, icons, and 7-day sparklines — zero static TradFi benchmarks. |
| `GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools` | Pulls real Solana DEX pool reserves (`total_reserve_in_usd`), 24h onchain DEX volume (`volume_usd.h24`), circulating `market_cap_usd`, normalized SPL supply, and top pool addresses in 30-mint batches across **501 verified SPL mints**. |
| `GET /rwas/list` + `GET /coins/list?include_platform=true` *(catalog sync)* | Used by [`scripts/sync-catalog.mjs`](scripts/sync-catalog.mjs) to sync all Solana SPL RWAs (`Backpack 78/78`, `xStocks`, `Ondo`, `PreStocks`, `Securitize`, `Remora`, `Tether`, `Paxos`) directly from CoinGecko into [`lib/assets.mjs`](lib/assets.mjs). |

All UI views link directly to [**Data powered by CoinGecko API**](https://www.coingecko.com/en/api), and every `/api/card.svg` export carries visible CoinGecko attribution.

---

## 5. How Solana is Used

- **501 Verified Solana SPL Mints across 270 Cataloged RWAs (269 Live, Active vs. Cataloged Filtering):** Every mint is validated via a zero-dependency **32-byte Ed25519 Base58 decoder** (`isValidSolanaMint`). The engine queries all **501 verified SPL mints** across **xStocks**, **Backpack Securities (100% coverage: `78/78` mints)**, **Ondo**, **PreStocks**, **Securitize**, **Remora**, **Tether Gold (`XAUt0`)**, and **PAX Gold**, while the UI **Active SPL Mints** counter (`~227 / 501`) strictly counts mints with live onchain activity (`volume24hUsd > 0 || liquidityUsd > 0 || marketCapUsd > 0`) — excluding dormant wrappers.
- **Direct Solana `mainnet-beta` RPC Verification (`getMultipleAccounts`):** On top active mints, [`lib/engine.mjs`](lib/engine.mjs) executes a timeout-bounded `mainnet-beta` JSON-RPC batch call (`encoding: jsonParsed`) to directly verify **`SPL Token` vs. `Token-2022`** program ownership and **dynamic onchain `decimals` & `supply`** (`BigInt` arithmetic — never assuming 6 or 9 decimals), surfaced directly inside each expanded issuer drawer alongside **Solscan** and top **Solana DEX pool** links (Raydium, Orca, Meteora via GeckoTerminal).
- **Sample Verified Solana Mainnet Mints:**
  - `NVDA` (`xStocks`): [`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`](https://solscan.io/token/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh) · `NVDA` (`Backpack`): [`NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv`](https://solscan.io/token/NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv)
  - `AAPL` (`xStocks`): [`XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp`](https://solscan.io/token/XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp) · `AAPL` (`Backpack`): [`AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8`](https://solscan.io/token/AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8)
  - `XAU` (`Tether Gold XAUt0`): [`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`](https://solscan.io/token/AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P) · `GLDx`: [`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`](https://solscan.io/token/Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re)

---

## 6. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Tested | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **270 Cataloged RWAs (`269` Live) / 501 Multi-Issuer SPL Aggregation** | ● | — | ✅ Live (`100%` Backpack Securities `78/78`, `xStocks`, `Ondo`, `PreStocks`, `Securitize`, `Remora`, `Tether`, `Paxos`) |
| **3-Card Live Pulse Strip (24h Vol, Top Momentum, Most Active)** | ● | — | ✅ Clickable tickers synced to both `24H Flow` and `All-Time Mcap` modes |
| **Dual Mode (`24H Flow` & `All-Time Mcap`) + 3-Stage RWA Microscope** | ● | — | ✅ `~$900T` Macro TAM (Savills & McKinsey) → live CoinGecko `~1,100+` Global RWAs → `269` live Solana RWAs (`Solana-Native` tagged) |
| **Pure-SVG Capital Flow Sankey + Verdict + Issuer Share + Thermometer** | ● | — | ✅ Pure SVG (`0 KB` chart libraries, zero viewBox clipping, mobile responsive) |
| **Live Media Studio (`/api/card.svg` + 1-Click PNG Share to X)** | ● | — | ✅ Global & `?asset=<id>&mode=flow|stock` with `400/404` validation |
| **Singleflight, 429 Backoff, Strict CSP & 16-Test `tests/verify.mjs`** | ● | — | ✅ Verified `16/16` checks (`BigInt` cent parity, `no-store` errors, 32-byte Base58 + Solana RPC, zero `unsafe-inline` CSP, XSS, path traversal, `leaks=0`) |
| **Historical 30d/90d Absorption Time-Series** | — | ● | Planned post-hackathon via scheduled snapshot store |

---

## 7. Stack & Repository Layout

```text
Solana RWA Absorption Meter/
├── package.json             # Minimal ESM marker ("type": "module", 0 dependencies)
├── server.mjs               # Zero-dependency Node 18+ HTTP server (405/400/404/CSP hardened)
├── vercel.json              # Vercel rewrites, Cache-Control (s-maxage=300) & CSP headers
├── .env.example             # COINGECKO_API_KEY template (zero real keys)
├── LICENSE                  # Apache-2.0 License
├── api/
│   ├── rwa.js               # Vercel Serverless Function -> GET/HEAD aggregated JSON
│   └── card.svg.js          # Vercel Serverless Function -> GET/HEAD validated 1200x630 SVG
├── lib/
│   ├── assets.mjs           # 270 RWAs & 501 verified Solana SPL mints synced from CoinGecko API
│   ├── engine.mjs           # Batched CoinGecko aggregator, 429 backoff, singleflight & math
│   └── card.mjs             # Escaped pure SVG 1200x630 card & error renderer
├── scripts/
│   └── sync-catalog.mjs     # Refresh multi-issuer Solana SPL catalog from CoinGecko
├── tests/
│   └── verify.mjs           # 14-check automated suite (cent parity, HTTP hardening, XSS, anti-leak)
└── public/
    ├── index.html           # Editorial terminal, ARIA tabs, clickable CoinGecko attribution
    ├── style.css            # Aevo obsidian dark tokens (#07080a) + responsive breakpoints
    ├── app.js               # Escaped DOM, pure SVG charts, expandable drawers & Media Studio
    ├── og-card.png          # 1200x630 Open Graph / X preview card
    ├── robots.txt           # Crawler indexing policy
    ├── Solana.svg           # Solana wordmark
    ├── coingeko.svg         # CoinGecko wordmark
    ├── TargesFi Logo.png    # TargetsFi brand mark & favicon
    ├── xcom.svg             # X.com icon
    └── screenshots/         # Real production-data screenshots (hero, Sankey flow, global card, NVDA card)
```

---

## 8. Local Setup & Reproducible Verification

```bash
# 1. Copy env template and set your CoinGecko Analyst/Pro API key
cp .env.example .env

# 2. (Optional) Refresh the 270-RWA / 501-mint Solana catalog directly from CoinGecko API
node scripts/sync-catalog.mjs

# 3. Run the 14-check automated verification suite
node tests/verify.mjs

# 4. Start local server (http://localhost:3000)
node server.mjs
```

### Live Newsletter / Substack Embed Example

```html
<!-- Global Index Card -->
<img src="https://srwaabs.vercel.app/api/card.svg" alt="Solana RWA Absorption Meter" width="1200" height="630" />

<!-- Single-Asset Card (All-Time Mcap Mode) -->
<img src="https://srwaabs.vercel.app/api/card.svg?asset=nvidia&mode=stock" alt="NVDA Solana RWA Absorption" width="1200" height="630" />
```

---

## 9. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `public/`, error messages, or git history — enforced automatically by `node tests/verify.mjs`.
- **No wallet custody or forced login:** 100% read-only editorial analytics with zero wallet popups required to inspect data or export media cards.
- **No fabricated or stale `$0.00` numbers:** Dead feeds fail closed, pre-minted vault FDV is reconciled against circulating market cap, and low-liquidity RWAs are honestly flagged **`Untapped on Solana`**.
- **No financial advice:** All metrics are deterministic onchain/market ratios for research and media reporting.
