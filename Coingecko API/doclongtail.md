
# Long Tail Builder Kit

Setup guides, AI tooling and four reference builds for **Long Tail**, a Solana hackathon by Coingecko API and Superteam (1 to 15 Dec 2026).

- **Live kit:** https://faint-thicket-5vqq.here.now/
- **For coding agents:** [`site/KIT.md`](site/KIT.md) has the whole kit in one file.

## Get started

1. Claim your free Analyst key with the [access form](https://tally.so/r/4arjxO). It's free until 31 Dec 2026.
2. Set up your AI tools:
   ```bash
   npx skills add coingecko/skills -g -y
   claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
   claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
   ```
3. Run the kit locally:
   ```bash
   git clone https://github.com/cg-growth/content.git
   cd content/hackathon-kits/long-tail-builder-kit
   cp env.example .env      # add your COINGECKO_API_KEY
   node dev/server.mjs      # http://localhost:5173
   ```
   You need Node 18 or newer, and nothing else to install.

## The recipes

| Track | Recipe | Folder |
|---|---|---|
| Consumer Apps | Wallet interface | `site/recipes/consumer-wallet/` |
| AI Agents | 24/7 market agent | `site/recipes/market-agent/` |
| Trading & Financial Markets | Screener with a decision log | `site/recipes/trading-screener/` |
| Analytics, Data & Media | Tokenized stocks on Solana | `site/recipes/rwa-analytics/` |

Each recipe has its own README, and an `xray.json` that maps every element on screen to the Coingecko API endpoints behind it.

The recipes are reference builds to learn from. Reskinned recipes won't be considered for prizes, so build your own idea. Scores, labels and decisions in the recipes are computed by the recipe code, not Coingecko API fields. They're not financial advice.

## How the API key stays private

The browser never sees a key. Pages call `/api/cg/<path>`, and that request gets the key added on the server:

- **Hosted kit:** here.now proxy routes (`site/.herenow/proxy.json`) add the key from an account variable. Only the paths listed in that file are forwarded.
- **Locally:** `dev/server.mjs` adds your key from `.env`, using the same route list.

Use the same pattern in your own project, so your key never ends up in client code.

## Layout

```
site/                  static site (no build step)
  index.html           home
  start/               Start here guide
  resources/           docs, guides, FAQ
  recipes/<slug>/      one folder per recipe: index.html, app.js, recipe.css, xray.json, data/, README.md
  shared/              kit.css, layout.js, cg.js (API client), xray.js (endpoint overlay), recipes.js
  KIT.md, llms.txt     the kit for coding agents
  .herenow/proxy.json  hosted proxy routes (the allowlist; no key inside)
dev/server.mjs         local server + proxy
record/                scripts that record the agent and trading demo runs
```

Maintained by the Coingecko API Growth team.



2
Claim your free Analyst key
Fill in the access form with your Earn profile. We'll email you a Coingecko API key with Analyst plan access, normally $129 a month, free until 31 Dec. It covers the REST API and WebSocket, with more capacity, deeper historical data and exclusive endpoints such as onchain megafilter, top traders and wallet data.

Base URL
https://pro-api.coingecko.com/api/v3
Auth header
x-cg-pro-api-key: YOUR_KEY
Solana network ID
solana (for every /onchain/networks/{network}/… path)
Keep the key private. Put it in .env, add .env to .gitignore and commit an .env.example. In a browser app, call the API from your server or a proxy, never with the key in client code.
Need webhooks? They aren't part of hackathon access. Email support@coingecko.com with the subject line "[Hackathon] Webhook access".

3
Set up your AI tools
Pick your coding tool, then copy both blocks: the Coingecko setup gives your agent live market and onchain data plus the API docs, and the Solana setup teaches it current Solana APIs and conventions.

Claude Code
Cursor
Codex
Coingecko API
Setup guide ↗
Copy
# Agent Skill: endpoint and SDK know-how
npx skills add coingecko/skills -g -y

# Coingecko MCP server: live market and onchain data
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp

# Docs MCP: search the Coingecko API docs
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
Solana
Setup guide ↗
Copy
# Solana skill: current Solana APIs and conventions
npx skills add https://github.com/solana-foundation/solana-dev-skill

# Solana MCP server: search Solana and Anchor docs
claude mcp add --transport http solana-mcp https://mcp.solana.com/mcp
Or paste this into your agent and it sets up Solana for you: Set up Solana for me: fetch and follow this guide https://solana.com/developers/docs/intro/agent-setup.md

4
Make your first call
This returns the live price and 24h change of SOL from onchain pools. Swap in any Solana token address.

curl
TypeScript
Python
Copy
curl "https://pro-api.coingecko.com/api/v3/onchain/simple/networks/solana/token_price/So11111111111111111111111111111111111111112?include_24hr_price_change=true" \
  -H "x-cg-pro-api-key: $COINGECKO_API_KEY"
The SDKs map endpoint paths to methods. Each endpoint page in the docs has copy-ready SDK examples, so check the exact method name there.

Useful next calls for Solana builds:

/onchain/networks/solana/tokens/{address}/info: name, logo, GT Score, mint and freeze authority, holder count
/onchain/networks/solana/trending_pools: what's moving onchain right now
/onchain/pools/megafilter?networks=solana: screen pools by liquidity, volume, age and safety checks
/onchain/wallets/{address}/pnl?networks=solana: realized and unrealized PnL for a wallet
/rwas/list: tokenized stocks, ETFs and commodities
Browse every endpoint →

5
Pick a track
Every track has a recipe you can open in the browser. Switch on "Show the API" to see the endpoint behind each element, then read the source.

Consumer Apps
Wallet interface
AI Agents
24/7 market agent
Trading & Financial Markets
Screener with a decision log
Analytics, Data & Media
Tokenized stocks on Solana
Not sure which track fits? If the main thing you built is the agent, enter AI Agents. If it's a tool for trading or managing money, enter Trading. If people mainly read what it produces, enter Analytics. If they mainly use it to do something, enter Consumer.

Before you submit
It works end to end, and a judge can run it from the README.
Coingecko API data is a core part of the product.
It uses Solana: onchain data, a wallet connection, a transaction, a payment or a program.
The README of your GitHub repository has setup steps, an env.example file (no real keys), a "How Coingecko API is used" section and a "How Solana is used" section.
The demo video is under 3 minutes and viewable by anyone with the link.
Data is attributed wherever it's shown.
You've posted about it on X and tagged @coingecko_api and @superteam.