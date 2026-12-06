> ## Documentation Index
> Fetch the complete documentation index at: https://docs.coingecko.com/llms.txt
> Use this file to discover all available pages before exploring further.

# Welcome to Coingecko API

#### Coingecko is the world's largest independent crypto data aggregator

The Coingecko API provides comprehensive crypto market data through REST endpoints, WebSocket streams, Webhooks, and AI-native tools.

* **[Coingecko](https://www.coingecko.com)** — 1,500+ exchanges, 21,000+ coins, 850+ categories
* **Onchain DEX data** — 220+ blockchain networks, 2,000+ DEXes, 52M+ tokens, powered by [GeckoTerminal](https://www.geckoterminal.com)

## Get Started

> [card] [Set Up Your API Key](https://docs.coingecko.com/docs/setting-up-your-api-key.md)
>
> Create your Coingecko API key and start making requests.

> [card] [Data Delivery Methods](https://docs.coingecko.com/docs/data-delivery-methods.md)
>
> Choose between REST API, WebSocket, and Webhooks.

> [card] [AI Integration](https://docs.coingecko.com/ai-integration.md)
>
> MCP servers, SKILL, CLI, and coding agent setup guides.

> [card] [Common Use Cases](https://docs.coingecko.com/docs/common-use-cases)
>
> Trading, portfolio tracking, market research, DeFi analytics, and more.

## Build

> [card] [Pro API Reference](https://docs.coingecko.com/reference/endpoint-overview.md)
>
> Full endpoint reference for paid plan users.

> [card] [Demo API Reference](https://docs.coingecko.com/demo/reference/endpoint-overview.md)
>
> Free Demo API with limited endpoints and rate limits.

> [card] [WebSocket](https://docs.coingecko.com/websocket.md)
>
> Ultra-low latency streaming with persistent connections.

> [card] [Webhooks](https://docs.coingecko.com/webhooks.md)
>
> Receive automated metadata updates via HTTP callbacks.

## Explore

> [card] [SDK](https://docs.coingecko.com/docs/sdk)
>
> Official TypeScript and Python SDKs.

> [card] [Spreadsheet Add-ons](https://docs.coingecko.com/docs/spreadsheet)
>
> Google Sheets and Excel integrations for crypto data.

> [card] [How-To](https://docs.coingecko.com/docs/how-to)
>
> Querying coin data, onchain data, and common API patterns.

> [card] [Endpoint Showcase](https://docs.coingecko.com/docs/endpoint-showcase.md)
>
> See which API endpoints power Coingecko and GeckoTerminal features.

***

[![Data Delivery Methods — REST API, WebSocket, and Webhooks](https://mintcdn.com/coingecko/i9l2MT4etZGYjSx8/assets/images/data-delivery-banner.png?fit=max\&auto=format\&n=i9l2MT4etZGYjSx8\&q=85\&s=2cebb5266f39b2ffe60b49ccc6d31760)](https://docs.coingecko.com/docs/data-delivery-methods.md)


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.

> ## Documentation Index
> Fetch the complete documentation index at: https://docs.coingecko.com/llms.txt
> Use this file to discover all available pages before exploring further.

# Setting Up Your API Key

> Create an API key and start making requests

**1. Sign up**

**👋 New to Coingecko API?**\
Create an account at [coingecko.com/en/api/pricing](https://www.coingecko.com/en/api/pricing).

**2. Create your API key**

Go to the [Developer Dashboard](https://www.coingecko.com/en/developers/dashboard) and click **+ Add New Key**.

![](https://mintcdn.com/coingecko/i9l2MT4etZGYjSx8/assets/images/add-new-key.png?fit=max\&auto=format\&n=i9l2MT4etZGYjSx8\&q=85\&s=1797176e930bf2d10181a7c56a72638a)

**3. Authenticate**

Follow the authentication guide for your plan:

> [card] [Pro API Authentication](https://docs.coingecko.com/reference/authentication.md)
>
> For paid plan users — Basic, Analyst, Lite, Pro, Pro+, and Enterprise.

> [card] [Demo API Authentication](https://docs.coingecko.com/demo/reference/authentication.md)
>
> For free Demo plan users.


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.



> ## Documentation Index
> Fetch the complete documentation index at: https://docs.coingecko.com/llms.txt
> Use this file to discover all available pages before exploring further.

# Errors & Rate Limits

> HTTP status codes, Coingecko error codes, and rate limit behavior

## Error Codes

### HTTP Status Codes

| Code | Description |
| - | - |
| `400` Bad Request | Invalid request — check your parameters. |
| `401` Unauthorized | Missing or invalid API key. |
| `403` Forbidden | Access blocked by the server. |
| `408` Timeout | Request took too long — usually caused by slow network on your end. |
| `429` Too Many Requests | Rate limit exceeded. Reduce call frequency or [upgrade your plan](https://www.coingecko.com/en/api/pricing). |
| `500` Internal Server Error | Unexpected server error. |
| `503` Service Unavailable | Check [status.coingecko.com](https://status.coingecko.com) for outages. |
| `1020` Access Denied | Blocked by CDN firewall rule. |

### Coingecko Error Codes

| Code | Description |
| - | - |
| `10002` Missing API Key | No API key provided. Pro API requires `x_cg_pro_api_key`, Demo API requires `x_cg_demo_api_key`. |
| `10005` Plan Restricted | Endpoint not available on your plan. [View plans](https://www.coingecko.com/en/api/pricing). |
| `10010` Invalid API Key | Wrong key type. If using a Pro key, your root URL must be `pro-api.coingecko.com`. |
| `10011` Invalid API Key | Wrong key type. If using a Demo key, your root URL must be `api.coingecko.com`. |
| `10014` Invalid Query Parameter | A query parameter is invalid or incorrectly formatted. `error_message` names the parameter (e.g. `per_page must be an integer`) — check the endpoint's parameter requirements. |
| CORS Error | Server didn't return CORS headers. Proxy requests through your backend instead of calling from the browser. |

## Rate Limits

* **Paid plans:** Rate limit depends on your [plan](https://www.coingecko.com/en/api/pricing).
* **Demo plan:** 100 calls/min.
* **Keyless (no API key):** IP-based rate limiting — shared across all users on the same IP.

> [!WARNING]
>
> All requests count toward your per-minute rate limit — including `4xx` and `5xx` errors.

> [!NOTE]
>
> **Using the API via Google Sheets?**\\
>
> Rate limit errors may occur due to shared IP addresses among Google Sheets users. For reliable performance, use a dedicated API key with a [paid plan](https://www.coingecko.com/en/api/pricing).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.

> ## Documentation Index
> Fetch the complete documentation index at: https://docs.coingecko.com/llms.txt
> Use this file to discover all available pages before exploring further.

# API Status

> Live status, incident history, and uptime for the Coingecko API

> [card] [Live Status](https://status.coingecko.com)
>
> Current API health and active incidents.

> [card] [Incident History](https://status.coingecko.com/incidents)
>
> Past incidents and maintenance events.

> [card] [Uptime Calendar](https://status.coingecko.com/incidents/uptime-calendar)
>
> Historical uptime by month.

![](https://mintcdn.com/coingecko/i9l2MT4etZGYjSx8/assets/images/api-status.png?fit=max\&auto=format\&n=i9l2MT4etZGYjSx8\&q=85\&s=7f21d8c635f4c4b138b704851d4c1a94)

> [!TIP]
>
> * Subscribe to status updates via Email, Slack, or Discord.
> * Use **Select services** to filter by Public or Pro API.


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.


