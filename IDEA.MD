# Solana RWA Absorption Meter — Edición "Raptor 3"

**Track:** Long Tail: Analytics, Data & Media with CoinGecko Data

**Objetivo:** 1er Lugar (`$3,000 USDC` + Plan CoinGecko API Lite por 1 año)

**Tesis Zero-to-One:** Un termómetro editorial en vivo que mide cuánto del mercado real de los **10 activos más famosos del mundo** (NVDA, TSLA, AAPL, MSFT, MSTR, COIN, SPY, QQQ, Oro y Plata) está absorbiendo Solana en liquidez y volumen reales — y convierte cada hallazgo en una **imagen viva incrustable en X, Substack y newsletters** sin iframes rotos ni dashboards pesados.

## 1. Qué Cortamos (Pasada Raptor 3 sobre tu borrador)

Tu borrador original ya tiene una tesis ganadora, pero tiene **5 piezas pesadas o frágiles** que te costarían tiempo y pueden romperse frente a los jueces. Así queda después de la poda Raptor 3:

- **Fuera Next.js App Router → Entra Astro 5 (SSR):** Para un medio de datos y analítica, Next.js añade complejidad de hidratación y peso innecesario. Astro entrega HTML puro a velocidad instantánea y mantiene tu `COINGECKO_API_KEY` 100% oculta en el servidor en un solo despliegue.
- **Fuera `Recharts` / `Tremor` → Entra SVG y CSS puro (0 KB de JS):** No necesitas cargar ~150 KB de librerías de gráficos solo para dibujar un medidor de absorción, 10 barras horizontales comparativas y minigráficos (*sparklines*) de 7d/30d. Con SVG puro en Astro se ven más limpios (estilo *Financial Times* / *Linear*) y cargan al instante.
- **Fuera `html-to-image` y modales complejos → Entra un Endpoint Dinámico de Tarjeta (`/api/card.svg`):** `html-to-image` suele fallar con fuentes externas, Safari y bordes cortados. Un endpoint en el servidor que genera una tarjeta SVG/PNG limpia con los datos vivos resuelve **tres cosas a la vez**:
    1. Botón **"Copiar / Descargar para X"** infalible en cualquier navegador.
    2. Vista previa dinámica (`og:image`) automática al pegar el link en X o Telegram.
    3. **Incrustación real en Substack y newsletters:** Substack y los correos **bloquean `<iframe>`**, pero aceptan `<img>` sin problemas. Dar un código `<img src="https://tu-app/api/card.svg?asset=nvda" />` que se actualiza solo cada 5 minutos es un detalle editorial que un juez de *Analytics & Media* nota al instante.
- **Fuera el efecto cascada de 40 llamadas a la API → Entra Agregación en Paralelo con Caché de 5 min:** Consultar 4 endpoints uno por uno para 10 activos (40 llamadas secuenciales) puede disparar timeouts en frío. Se reemplaza por llamadas en paralelo (`Promise.allSettled`) agrupando múltiples contratos de Solana por lote y sirviendo todo desde una única respuesta cacheada 5 minutos en el borde.
- **Fuera tablas con 12 columnas → Entra Veredicto Editorial Automático:** El jurado exige *"Show what the numbers mean, not just the numbers"*. Encima de los 10 activos, una línea determinista resume el titular del día (*"Hoy Solana absorbe el X% del volumen RWA; NVDA lidera la migración (+14% en 7d), mientras Plata sigue sin explotar (0.4%)."*).

## 2. Experiencia Mínima (1 Sola Pantalla, 3 Segundos)

Cero registros, cero wallets obligatorias para leer y cero pestañas ocultas:

1. **El Termómetro Global + Titular del Día (Arriba del pliegue):**
    - Un único porcentaje gigante: **Solana RWA Absorption Index (`XX.X%`)**.
    - Debajo, la barra comparativa limpia (**Solana DEXs** vs. **Ethereum / Otras redes**), el total de **Liquidez Real en Pools de Solana** frente al **Market Cap Emitido** (desenmascarando activos "de papel" sin liquidez) y el titular automático generado por reglas matemáticas puras.
2. **El Radar de los 10 Activos Clave (NVDA, TSLA, AAPL, MSFT, MSTR, COIN, SPY, QQQ, XAU, XAG):**
    - Una tabla ultra-limpia con solo **4 columnas útiles**:
        1. **Activo y Categoría** (`Acción` / `ETF` / `Commodity`).
        2. **Absorción Solana (%)** con barra visual directa.
        3. **Velocidad 7d/30d** (tendencia de migración con flecha verde/roja + *sparkline* SVG).
        4. **Liquidez Real vs. Emitido** (ratio de liquidez real en Raydium/Orca/Meteora con enlace directo al pool en Solana).
    - *Toque de honestidad editorial:* Si alguno de los 10 activos (por ejemplo Plata/XAG) tiene absorción cercana a `0%` en Solana, se etiqueta claramente como **"Oportunidad Sin Explotar en Solana"** en lugar de ocultarlo. Eso convierte un hueco de mercado en un titular periodístico.
3. **Motor Viral en 1 Clic (Media):**
    - Cada fila y el termómetro global tienen dos botones discretos: **"Compartir en X"** (abre X con el titular exacto + imagen viva) y **"Incrustar en Newsletter"** (copia el snippet `<img>` vivo).

## 3. Stack Raptor 3 y Arquitectura de Datos

| **Capa** | **Tecnología** | **Por qué es superior para este track** |
| --- | --- | --- |
| **Framework + Proxy Seguro** | **Astro 5 (`output: 'server'`) + TypeScript** en **Cloudflare Pages** o **Vercel** | 1 solo proyecto, 0 KB de JS innecesario, API Key oculta en servidor y caché Edge de 5 minutos (`Cache-Control: s-maxage=300, stale-while-revalidate=60`). |
| **Gráficos y UI** | **Tailwind CSS + SVG puro** | Estética de medio financiero de alto nivel, respuesta instantánea en móvil y escritorio sin librerías pesadas. |
| **Motor Viral (X + Newsletters)** | **Endpoint `/api/card.svg`** (SVG vectorial generado en servidor, opcional PNG) | Funciona en X, Telegram, Substack, Beehiiv y GitHub READMEs con atribución fija de **CoinGecko API**. |
| **Datos CoinGecko (Plan Analyst)** | `/rwas/markets`, `/rwas/{id}`, `/rwas/{id}/tickers`, `/rwas/{id}/market_chart` y `/onchain/networks/solana/tokens/{addresses}/pools` | Un solo servicio en `src/lib/coingecko.ts` consolida las 3 métricas (Absorción %, Migración 7d/30d y Liquidez Real vs. Emitido) sin repetir llamadas. *(Validar IDs exactos con `/rwas/list` y Docs MCP en el Día 1).* |
| **Integración Solana** | **Datos onchain `solana` + RPC de verificación de supply + Enlaces directos a pools** (opcional: 1 endpoint **Solana Blink** `/api/actions/meter`) | Demuestra integración real y auditable con Solana (mints verificados, pools DEX activos en Raydium/Orca/Meteora y opción de abrir/compartir el dato vía Blink) sin obligar a conectar wallet para leer. |

Plaintext

# 

```
                [CoinGecko Analyst API]
  /rwas/markets · /rwas/{id}/tickers · /rwas/{id}/market_chart
       /onchain/networks/solana/tokens/{mints}/pools
                           │
        (Caché Edge 5 min — COINGECKO_API_KEY en servidor)
                           ▼
        [src/lib/absorption.ts — Motor Determinista]
        • Solana Absorption Share (%)
        • Velocidad de Migración (7d / 30d)
        • Ratio Liquidez Real vs. Market Cap Emitido
        • Titular Editorial Automático (0 alucinaciones)
                           │
           ┌───────────────┴───────────────┐
           ▼                               ▼
   [index.astro (0 KB JS)]         [/api/card.svg]
   • Termómetro Global             • Tarjeta lista para X
   • Tabla de los 10 RWAs          • Widget vivo para Substack/Blogs
   • Atribución CoinGecko          • Open Graph dinámico (og:image)
```

## 4. Repository Layout (Solo 8 Archivos Reales de Código)

Estructura plana, auditable en menos de 30 segundos y lista para correr con `npm install && npm run dev`.

Plaintext

# 

```
solana-rwa-meter/
├── README.md                    # URL live, setup en 2 comandos, capturas,
│                                # "How CoinGecko API is used" y "How Solana is used"
├── .gitignore                   # Bloquea .env, dist/ y .astro/
├── .env.example                 # COINGECKO_API_KEY=your_analyst_key_here
├── astro.config.mjs             # output: 'server' + adapter (cloudflare/vercel) + tailwind
├── package.json                 # Dependencias mínimas: astro, tailwindcss (y @solana/web3.js opcional)
└── src/
    ├── lib/
    │   ├── assets.ts            # Los 10 activos (NVDA, TSLA, AAPL, MSFT, MSTR, COIN, SPY, QQQ, XAU, XAG)
    │   │                        # con sus RWA IDs y mints verificados en Solana
    │   ├── coingecko.ts         # Cliente Analyst API server-side (paralelo + caché 5 min)
    │   └── absorption.ts        # Calcula las 3 métricas, el índice global y el titular editorial
    ├── components/
    │   ├── GaugeSvg.astro       # Termómetro SVG puro (0 KB JS) + Liquidez Real vs. Emitido
    │   ├── AssetRow.astro       # Fila limpia con barra de absorción, sparkline SVG y links a pools Solana
    │   └── CoinGeckoBadge.astro # Atribución oficial obligatoria "Data powered by CoinGecko API"
    └── pages/
        ├── index.astro          # Dashboard editorial único + botones Share to X / Copy Embed
        └── api/
            ├── rwa.ts           # JSON público cacheado (5 min) con todas las métricas
            └── card.svg.ts      # Generador vectorial en vivo para X, og:image y newsletters
```

## 5. Por Qué Esta Versión Raptor 3 Ganaría el 1er Lugar

En el track **Analytics, Data & Media**, la mayoría de los competidores subirá dashboards lentos y genéricos de memecoins que nadie volverá a abrir. Esta versión domina exactamente lo que buscan los jueces:

1. **Responde una pregunta periodística millonaria en 3 segundos:** *"¿Realmente están migrando las acciones y commodities del mundo a Solana, o es solo volumen de papel?"* Cualquier lector en X, analista de fondos o creador de newsletter entiende inmediatamente los 10 tickers (`NVDA`, `TSLA`, `AAPL`, `SPY`, `XAU`...).
2. **Verdadera vocación de "Media" (distribución nativa):** Al sustituir `<iframe>` y `html-to-image` por un endpoint vivo `/api/card.svg`, tu medidor se puede incrustar literalmente mañana en newsletters de Substack, artículos de investigación y tuits con datos que se actualizan solos. Eso es exactamente lo que premia la palabra *Media* en el título del track.
3. **Exprime el diferencial *Long Tail* de CoinGecko sin desperdiciar cuota:** Combina endpoints exclusivos de **RWAs** (`/rwas/markets`, `tickers`, `market_chart`) con los endpoints **Onchain de Solana** (`/pools`) para destapar una verdad que ningún otro agregador muestra: **cuánta liquidez real existe vs. cuánto valor emitido en papel**.
4. **Velocidad y fiabilidad de nivel Raptor 3:** Al correr en Astro SSR con SVG puro y caché en el borde de 5 minutos, la página abre en menos de medio segundo, no se rompe al probarse en móvil y nunca expone tu API Key.
5. **Independencia total si compites en varios tracks:** Es un producto 100% editorial y analítico (sin trading, sin app móvil nativa y sin agente autónomo), cumpliendo limpiamente la regla de *"un proyecto distinto por track"*.

### Plan exprés de 3 días (Cero bloqueos)

- **Día 1:** Reclama tu Analyst Key (antes del 12 dic, 23:59 UTC), consulta `/rwas/list` usando el **CoinGecko Docs MCP** para mapear los IDs exactos y mints en Solana de los 10 activos en `src/lib/assets.ts`, y construye `coingecko.ts` + `absorption.ts` + `api/rwa.ts`.
- **Día 2:** Construye `index.astro`, `GaugeSvg.astro`, `AssetRow.astro` y el generador viral `api/card.svg.ts` (con atribución visible de CoinGecko). Despliega en Cloudflare Pages o Vercel.
- **Día 3:** Prueba pegando tu URL en el validador de tarjetas de X para verificar el `og:image` dinámico, haz un chequeo `git grep` anti-leaks, graba el video demo de 2:15 min (historia del hallazgo → recorrido por los 10 activos → prueba en vivo del embed para newsletter y descarga para X) y entrega el repo con capturas reales.