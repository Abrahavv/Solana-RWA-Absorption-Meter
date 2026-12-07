# Solana RWA Absorption Meter

**Real-time editorial analytics and embeddable media engine measuring how much traditional stock, ETF, and commodity liquidity Solana absorbs onchain across all SPL issuers.**

| | |
| --- | --- |
| **Live App** | https://srwaabs.vercel.app |
| **Track** | Long Tail: Analytics, Data & Media with CoinGecko Data |
| **Built by** | **TargetsFi** (`targetsfi`) |
| **Coverage** | **91 RWAs** · **203 Verified Solana SPL Mints** (`xStocks`, `Backpack Securities`, `Ondo`, `Securitize`, `Tether Gold`, `PAX Gold`) |
| **Architecture** | **Zero-Build** (`0 npm install`, pure Node 18+ ESM + Vanilla HTML/CSS/SVG + Vercel Functions) |
| **Data Attribution** | **Data powered by CoinGecko API** (Analyst / Pro v3 + Onchain Solana) |
| **License** | Apache-2.0 |

> ### `Zero-Build (0 npm install) · 91 RWAs / 203 SPL Mints · Singleflight 5-min Edge Cache · Live Embeddable /api/card.svg · 0 Leaked Secrets`
>
> **Solana RWA Absorption Meter** answers the most important institutional question in tokenized real-world assets in 3 seconds: *how much of the world's real-world asset liquidity is actually migrating to Solana DEX pools vs. sitting as illiquid paper across other chains?*
>
> Instead of tracking a single issuer, the server-side deterministic engine (`lib/engine.mjs`) aggregates **every verified Solana SPL issuer** per asset (`xStocks` + `Backpack Securities` + `Ondo` + `Securitize` + `Tether Gold XAUt0` + `PAX Gold`) in parallel batched calls protected by **singleflight coalescing** and a **5-minute edge cache**, exposing both **24H Flow (Volume Share)** and **All-Time Stock (Onchain Market Cap Share)** alongside a 3-stage **TradFi → Global RWA → Solana** capital cascade. Every finding is instantly distributable via live `/api/card.svg` newsletter embeds (`<img>` for Substack/Beehiiv/GitHub) and 1-click **PNG clipboard copy** for X.

---

## For Judges: Verify in 60 Seconds

- **Live Production App:** https://srwaabs.vercel.app
- **Live JSON API (5-min Edge Cache):** https://srwaabs.vercel.app/api/rwa
- **Live Embeddable SVG Card:** https://srwaabs.vercel.app/api/card.svg · https://srwaabs.vercel.app/api/card.svg?asset=nvda

```bash
# 1. Configure your CoinGecko Analyst/Pro API key (never exposed to browser)
cp .env.example .env

# 2. Run the automated verification suite (catalog integrity, singleflight, live API, SVG cards, anti-leak scan)
node tests/verify.mjs

# 3. Launch the zero-build server (0 npm install required)
node server.mjs
# Open http://localhost:3000
```

### Before vs. After (Generic RWA Dashboards vs. Solana RWA Absorption Meter)

| Dimension | Generic RWA Dashboards | Solana RWA Absorption Meter |
| :--- | :--- | :--- |
| **Issuer Coverage** | Single issuer or fragmented ticker pages | **Multi-issuer aggregation** (`xStocks` + `Backpack` + `Ondo` + `Securitize` + `Tether/Paxos`) across **91 RWAs / 203 SPL mints** |
| **Real vs. Paper Liquidity** | Shows issued market cap only | Exposes **Solana Real DEX Pool Reserves vs. Issued Mcap** and **TradFi Untokenized TAM** |
| **Media Distribution** | Broken `<iframe>` or manual screenshots | Live **`/api/card.svg`** (`<img>` for Substack/Newsletters) + **1-click PNG copy for X (`Ctrl+V`)** |
| **Editorial Context** | Raw tables with 15 columns | **Deterministic Editorial Verdict** + **Issuer Share Chart** + **Daily Volume Thermometer** |
| **Performance & Security** | Heavy JS bundles + client-exposed keys | **0 KB chart libs**, pure SVG, **0 `npm install`**, server-only `COINGECKO_API_KEY` |

---

## 1. What It Is

**In one sentence:** An institutional data-journalism terminal that measures Solana's real share of tokenized stocks, ETFs, and commodities — and turns every live metric into an embeddable visual card for X, Substack, and research reports.

### Core Capabilities

1. **Dual-Mode Absorption Index (`24H Flow` vs. `All-Time Mcap`):** Switch seamlessly between 24-hour Solana DEX volume capture and cumulative Solana onchain market cap share.
2. **True-Scale Microscope Waffle Zoom:** Visualizes the real capital cascade from **01 · TradFi Real-World Ocean** (`#F5E727`, 99.986% untokenized) → **~7,370× Zoom** → **02 · Inside Tokenized RWAs** (`#14F195` Solana Share vs. `#38bdf8` Other Chains) without logarithmic distortion.
3. **Editorial Verdict + Multi-Issuer Breakdown & Expandable Rows:** Deterministic daily headline (adapting to `24H Flow` and `All-Time Mcap`), live Solana issuer share chart (`xStocks`, `Backpack Securities`, `Ondo`, `Securitize`, `Tether`, `Paxos`), and clickable table rows to inspect every individual SPL mint and DEX pool.
4. **Absorption Ranking Chart & Daily Volume Thermometer:** Interactive Top-15 absorption bar chart (click any bar to jump to and expand that asset) + logarithmic `$0–$100M/day` Solana RWA DEX volume thermometer (`COLD` / `WARMING` / `HEATING UP` / `BREAKOUT`).
5. **Live Media Studio (`/api/card.svg` + 1-Click PNG):** Global and per-asset (`?asset=nvda&mode=stock`) server-rendered `1200×630` SVG cards with `"Data powered by CoinGecko API"` attribution, plus an interactive preview modal with synchronous `ClipboardItem` PNG copy for X (`Ctrl+V`).

---

## 2. The Problem, With Sources

1. **Fragmented multi-issuer liquidity on Solana:** Tokenized equities on Solana are split across multiple SPL issuers (e.g., `AAPL` trades as `AAPLx` via xStocks, `AAPL` via Backpack Securities `AAPLEDt8…LnB8`, and `AAPLon` via Ondo). Looking at a single mint undercounts Solana's true liquidity and volume.
2. **Paper issuance vs. real DEX depth:** Many tokenized RWAs report tens of millions in issued market cap while holding near-zero real DEX pool liquidity. Without comparing **DEX pool reserves** against **issued market cap**, readers cannot distinguish liquid onchain markets from illiquid wrappers.
3. **Newsletters and X block `<iframe>`:** Financial media creators on Substack, Beehiiv, and X cannot embed interactive dashboards. Server-rendered live SVG cards (`<img src=".../api/card.svg?asset=nvda" />`) and 1-click PNG export solve native distribution.

---

## 3. How It Works

```mermaid
flowchart TD
  A["CoinGecko Pro API<br/>GET /rwas/markets?per_page=100&amp;sparkline=true (1 call)"] --> C["lib/engine.mjs<br/>Singleflight Coalescing · 5-min Edge Cache"]
  B["CoinGecko Onchain Solana<br/>GET /onchain/networks/solana/tokens/multi/{mints} (batched 30/call)"] --> C
  C --> D["Deterministic Aggregation<br/>Multi-Issuer Sums · 3-Stage Funnel · Issuer Breakdown · Editorial Verdict"]
  D --> E["GET /api/rwa (JSON)<br/>Cache-Control: s-maxage=300"]
  D --> F["GET /api/card.svg (?asset=&amp;mode=)<br/>1200x630 Vector Card + CoinGecko Attribution"]
  E --> G["public/index.html + app.js<br/>Aevo Obsidian UI · Pure SVG Charts · 1-Click PNG Share to X"]
```

---

## 4. How CoinGecko API is Used

All CoinGecko requests execute **strictly server-side** in [`lib/engine.mjs`](lib/engine.mjs) using `x-cg-pro-api-key` from `.env` / Vercel Environment Variables (the browser never sees `COINGECKO_API_KEY`):

| Endpoint | Purpose |
| :--- | :--- |
| `GET /rwas/markets?per_page=100&page=1&sparkline=true` | Pulls global tokenized price, 24h delta, global tokenized market cap, global 24h volume, asset icons, and 7-day sparkline series for all tracked RWAs in **1 single request**. |
| `GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools` | Pulls real Solana DEX pool reserves (`total_reserve_in_usd`), 24h onchain DEX volume (`volume_usd.h24`), normalized SPL supply, and top pool addresses in parallel 30-mint batches across all **203 verified SPL mints**. |
| `GET /coins/list?include_platform=true` *(catalog sync)* | Used offline by [`scripts/sync-catalog.mjs`](scripts/sync-catalog.mjs) to keep the multi-issuer Solana SPL mint catalog in [`lib/assets.mjs`](lib/assets.mjs) up to date. |

All UI views and `/api/card.svg` cards display visible **"Data powered by CoinGecko API"** attribution.

---

## 5. How Solana is Used

- **203 Verified Solana SPL Mints across 91 RWAs:** Every tracked RWA maps to its real Solana SPL token mints across **xStocks**, **Backpack Securities**, **Ondo**, **Securitize**, **Tether Gold (`XAUt0`)**, and **PAX Gold**, with direct links to **Solscan** and the highest-liquidity **Solana DEX pool** (Raydium, Orca, Meteora via GeckoTerminal).
- **Sample Verified Solana Mainnet Mints:**
  - `NVDA` (`xStocks`): [`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`](https://solscan.io/token/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh) · `NVDA` (`Backpack`): [`NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv`](https://solscan.io/token/NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv)
  - `AAPL` (`xStocks`): [`XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp`](https://solscan.io/token/XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp) · `AAPL` (`Backpack`): [`AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8`](https://solscan.io/token/AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8)
  - `XAU` (`Tether Gold XAUt0`): [`AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P`](https://solscan.io/token/AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P) · `GLDx`: [`Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re`](https://solscan.io/token/Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re)

---

## 6. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Tested | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **91 RWAs / 203 Multi-Issuer Solana SPL Aggregation** | ● | — | ✅ Live (`xStocks`, `Backpack`, `Ondo`, `Securitize`, `Tether`, `Paxos`) |
| **Dual Mode (`24H Flow` & `All-Time Mcap`) + 3-Stage Funnel** | ● | — | ✅ Live with colored SVG cascade (`TradFi → RWA → Solana`) |
| **Editorial Verdict + Issuer Share Chart + Volume Thermometer** | ● | — | ✅ Pure SVG (`0 KB` chart libraries) |
| **Live `/api/card.svg` + 1-Click PNG Share to X** | ● | — | ✅ Global & `?asset=<ticker>&mode=flow|stock` |
| **Singleflight 5-min Cache & Automated `tests/verify.mjs`** | ● | — | ✅ Verified zero-secret leaks & concurrent coalescing |
| **Historical 30d/90d Absorption Time-Series** | — | ● | Planned post-hackathon via scheduled snapshot store |

---

## 7. Stack & Repository Layout

```text
Solana RWA Absorption Meter/
├── server.mjs               # Zero-dependency Node 18+ static server + /api/rwa + /api/card.svg
├── vercel.json              # Vercel rewrites & Cache-Control (s-maxage=300)
├── .env.example             # COINGECKO_API_KEY template (no real keys)
├── api/
│   ├── rwa.js               # Vercel Serverless Function -> aggregated JSON
│   └── card.svg.js          # Vercel Serverless Function -> 1200x630 live SVG card
├── lib/
│   ├── assets.mjs           # 91 RWAs & 203 verified Solana SPL mints + TradFi benchmarks
│   ├── engine.mjs           # Batched CoinGecko aggregator, singleflight cache & issuer breakdown
│   └── card.mjs             # Pure SVG 1200x630 card generator (global & per-asset)
├── scripts/
│   └── sync-catalog.mjs     # Refresh multi-issuer Solana SPL catalog from CoinGecko
├── tests/
│   └── verify.mjs           # Automated verification suite (catalog, singleflight, SVG, anti-leak)
└── public/
    ├── index.html           # Single-screen editorial terminal + Open Graph tags
    ├── style.css            # Aevo obsidian dark tokens (#07080a) + surgical 1px borders
    └── app.js               # Pure SVG charts, search/sort, Copy <img>, 1-click PNG Share to X
```

---

## 8. Local Setup & Reproducible Verification

```bash
# 1. Copy env template and set your CoinGecko Analyst/Pro API key
cp .env.example .env

# 2. (Optional) Refresh the 91-RWA / 203-mint Solana catalog
node scripts/sync-catalog.mjs

# 3. Run automated verification suite
node tests/verify.mjs

# 4. Start local server (http://localhost:3000)
node server.mjs
```

### Live Newsletter / Substack Embed Example

```html
<!-- Global Index Card -->
<img src="https://srwaabs.vercel.app/api/card.svg" alt="Solana RWA Absorption Meter" width="1200" height="630" />

<!-- Single-Asset Card (All-Time Mcap Mode) -->
<img src="https://srwaabs.vercel.app/api/card.svg?asset=nvda&mode=stock" alt="NVDA Solana RWA Absorption" width="1200" height="630" />
```

---

## 9. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `public/` or client bundles — enforced automatically by `node tests/verify.mjs`.
- **No wallet custody or forced login:** 100% read-only editorial analytics with zero wallet popups required to inspect data or export media cards.
- **No fabricated numbers:** Assets with minimal Solana DEX activity are explicitly labeled **`Untapped on Solana`** rather than hidden.
- **No financial advice:** All metrics are deterministic onchain/market ratios for research and media reporting.
