---
name: frontend-aevo-coingecko-ui
description: Sistema de diseño frontend ultra-limpio que combina la densidad informativa del CoinGecko Builder Kit con la estética oscura monocromática de Aevo (fondo negro obsidiana y tipografía principal blanca). Usar al crear interfaces HTML/CSS/JS o Astro para aplicaciones Solana + CoinGecko API sin librerías de gráficos pesadas.
---

# Frontend UI — Estilo Aevo × Arquitectura de Datos CoinGecko

## Regla de Oro Visual (Estricta)
- **Solo fondo oscuro profundo + texto principal blanco puro.**
- **PROHIBIDO:** degradados de colores, botones morados/cian neón, sombras brillantes (*glows*), fondos azulados saturados, animaciones pesadas o librerías de UI/gráficos (`Chart.js`, `Recharts`, `MUI`, `Chakra`).
- **Acentos semánticos mínimos:** usar verde (`#22C55E`) y rojo (`#EF4444`) **únicamente** en cifras de variación (`+2.81%` / `-1.7%`), mini-sparklines direccionales o un punto de estado de 6px. Nunca en botones principales, títulos ni fondos de tarjetas.

## 1. Tokens de Diseño (Copiar directo en `style.css`)

```css
:root {
  /* Superficies (estilo Aevo obsidiana) */
  --bg-canvas: #07080a;
  --bg-surface: #0d0f13;
  --bg-elevated: #13161c;
  --bg-hover: #181c24;

  /* Bordes quirúrgicos 1px */
  --border-subtle: #1c2028;
  --border-strong: #2c323e;
  --border-active: #ffffff;

  /* Tipografía estricta blanco + grises neutros */
  --text-primary: #ffffff;
  --text-secondary: #8b929e;
  --text-muted: #565d6a;

  /* Semántica mínima (solo deltas y alertas) */
  --pos: #22c55e;
  --neg: #ef4444;
  --warn: #eab308;

  /* Tipografía y radios */
  --font-sans: "Inter", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  --radius-sm: 6px;
  --radius-md: 10px;
}
```
