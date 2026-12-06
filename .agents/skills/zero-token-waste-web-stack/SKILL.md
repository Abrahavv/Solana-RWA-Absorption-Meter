---
name: zero-token-waste-web-stack
description: Stack web minimalista sin build step (HTML + CSS + Vanilla JS + Proxy allowlist en 1 archivo) basado en el CoinGecko Long Tail Builder Kit. Usar al construir web apps para Solana + CoinGecko API minimizando consumo de tokens LLM y errores de compilación.
---

# Stack "Cero Desperdicio de Tokens" (Basado en el Long Tail Builder Kit)

## Principio Base
Construir aplicaciones web con **0 build step, 0 bundlers y 0 `npm install`**, separando estrictamente la interfaz estática del proxy de servidor para proteger la `COINGECKO_API_KEY`.

## Reglas Estrictas para el Agente
- **NO instalar ni usar:** React, Next.js, Vite, Webpack, TypeScript, npm packages innecesarios ni bases de datos.
- **USAR SIEMPRE:** HTML semántico, CSS puro (o Tailwind CDN solo si se solicita) y Vanilla JavaScript ES Modules nativos en el navegador.
- **Privacidad de credenciales:** El navegador **nunca** ve ni importa `COINGECKO_API_KEY`. Todas las peticiones de mercado pasan por `/api/cg/<path>` con una **lista blanca explícita (`allowlist`)** de rutas permitidas.
- **Verificación previa:** Consultar `coingecko-docs` MCP antes de escribir llamadas a endpoints para evitar inventar rutas o campos JSON.
- **Atribución obligatoria:** Incluir siempre *"Data powered by CoinGecko API"* en la interfaz visible.

## Componentes del Stack

| Capa | Implementación | Detalle Clave |
| :--- | :--- | :--- |
| **Frontend (`0 build step`)** | `public/index.html` + `public/style.css` + `public/app.js` | Módulos ES nativos (`<script type="module">`). Solo consume `/api/cg/<path>`. |
| **Proxy Local (0 dependencias)** | `server.mjs` (Node 18+ nativo: `node:http` + `fetch`) | Lee `COINGECKO_API_KEY` desde `.env`, valida `allowlist`, añade header `x-cg-pro-api-key` y aplica caché en memoria (30s–300s). Se ejecuta con `node server.mjs`. |
| **Proxy Producción** | `functions/api/cg/[[path]].js` (Cloudflare Pages) **o** `.herenow/proxy.json` (here.now) **o** `api/cg/[...path].js` (Vercel) | Mismo patrón `/api/cg/<path>` + `allowlist` leyendo la clave desde variables de entorno del hosting. |
| **Solana (Sin polyfills)** | `window.solana` (Phantom/Solflare) + `@solana/web3.js` vía ESM CDN (`https://esm.sh/@solana/web3.js`) | Evita errores de `Buffer` y configuración de Webpack/Vite. Si requiere construir transacciones complejas, armarlas en el endpoint serverless y firmar en cliente con `signAndSendTransaction`. |

## Estructura Mínima de Archivos

```text
proyecto-longtail/
├── README.md                    # Setup en 1 comando (`node server.mjs`), capturas y atribución CoinGecko
├── .gitignore                   # Ignora .env y secretos
├── .env.example                 # COINGECKO_API_KEY=your_analyst_key_here
├── server.mjs                   # Servidor estático local + proxy allowlist (~50 líneas, Node 18+)
├── functions/api/cg/[[path]].js # Proxy serverless equivalente para producción (Cloudflare Pages / here.now)
└── public/
    ├── index.html               # 1 sola pantalla limpia + atribución oficial CoinGecko API
    ├── style.css                # Estética minimalista de alto contraste
    └── app.js                   # Lógica de negocio + fetch a `/api/cg/...` + firma Solana
```
