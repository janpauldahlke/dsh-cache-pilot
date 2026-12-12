<h1 align="center">dsh-cache-pilot</h1>

<p align="center">
  <strong>KV-cache warmth indicator, smart compaction router, and closed-form EOQ cost-optimum cockpit for <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> (<code>dsh</code>)</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-cache-pilot"><img src="https://img.shields.io/npm/v/dsh-cache-pilot?color=16a34a&amp;label=npm" alt="npm version" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-2563eb" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-334155" alt="Node >=20" />
  <img src="https://img.shields.io/badge/agent%20tools-0%20tokens-16a34a" alt="Zero Turn-1 Token Tax" />
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/janpauldahlke/dsh-cache-pilot/main/media/cockpit.webp" width="440" alt="dsh-cache-pilot live cockpit showing Session/Weekend spend, EOQ Optimum Radial, and Smart Compaction Router" />
</p>

---

## Why `dsh-cache-pilot` Exists

Long coding and research sessions in agent harnesses silently bleed money in two places:
1. **The 3–5 minute pause cliff:** Stepping away for coffee while holding a 300k–600k context expires provider KV-cache prefixes; the very next turn re-bills the entire prompt at full uncached input rates.
2. **Runaway context & expensive compaction:** Leaving compaction at `80% × 1M` keeps every turn bloated, while compacting with a frontier reasoning model burns high-effort thinking tokens just to write a summary.

`dsh-cache-pilot` solves both with **zero upstream forks**, **zero agent tools (`0` tokens added to Turn 1)**, and **zero config-file mutations**.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Web Client Face (lib/client.js · Zero CSS Sidecars)"]
        PILL["CacheWarmthPill<br/>(conversation.composer.dock)"]
        PANE["CockpitPane + OptimumRadial SVG<br/>(sidebar.right.pane.tab)"]
    end

    subgraph Host["Cordis Host Face (lib/index.js)"]
        ROUTES["HTTP API<br/>/api/cache-pilot/{health,state,settings,sync}"]
        ROUTER["Smart Compaction Router<br/>llm/stream · { global: true } · WeakSet"]
        METER["Passive Telemetry & EMA<br/>session/event · (session, event)"]
        SYNC["Passive Pricing Sync<br/>OpenRouter /api/v1/models (6h cache)"]
    end

    subgraph Core["Hermetic Pure Core (lib/core.mjs · node --test < 50ms)"]
        EOQ["Closed-Form EOQ + Coherence Bias"]
        STATE["Warmth Machine (Green / Amber / Red / Blue)"]
        ROUTE["smart-auto · local-first · pinned"]
    end

    VAULT[(".dsh/storages/dsh-cache-pilot/<br/>settings · telemetry · pricing-cache")]

    PILL & PANE <--> ROUTES
    ROUTES & ROUTER & METER --> Core
    ROUTES & METER & SYNC <--> VAULT
```

---

## Features (`v0.1.0`)

### 1. Cache-Warmth Pill (`conversation.composer.dock`)
| State | Condition | What It Shows |
|---|---|---|
| **Green (Hot)** | `< 2m 30s` idle | Prefix warm — steps cost pennies |
| **Amber (Cooling)** | `2m 30s – 4m 00s` | Cooling — estimated warm `/compact` cost |
| **Red (Cold)** | `> 4m 00s` or model switch | Likely expired — **exact estimated cold-send `$`** + action hint |
| **Blue (Local)** | Local provider (`llama-local`, `ollama`, `127.0.0.1`) | `$0.00` local KV-cache |

Hovering the pill displays live **Session `$`** (split into **Uncached / Cached / Output**), **Rolling Weekend `$`** vs. your budget target, and the active **Tier Badge** (`Flex :floor`, `Standard`, or `Local`).

### 2. Smart Compaction Router (`llm/stream`, `{ global: true }`)
Intercepts only `options.purpose === 'compaction'` using detached frozen `rewrittenOptions` and a `WeakSet` guard — coexisting cleanly alongside editorial overlays like [`dsh-compaction-studio`](https://github.com/janpauldahlke/the-ivory-tower/tree/main/packages/dsh-compaction-studio). **Always pins compaction thinking to `low` / off.**

- **`smart-auto` (default):** Warm (`Green`/`Amber`) → self-summarize on the active model; Cold (`Red`) or context overflow → configured cheap compaction model (e.g., `qwen/qwen3.8-27b` or `google/gemini-4-hydrogen:floor`).
- **`local-first`:** Routes to a configured local GPU endpoint when context fits `localContextBudgetTokens` (`$0.00`), spilling over to your cheap cloud summarizer if exceeded.
- **`pinned`:** Always routes compaction to your chosen model with an automatic overflow safety net.

### 3. Optimum Radial (`sidebar.right.pane.tab`)
Interactive SVG gauge driven by a closed-form Economic Order Quantity (EOQ) optimum:

$$C^* = R + \sqrt{\frac{\Delta \cdot \text{Cost}_{\text{compact}}}{\tfrac{1}{2}\big(P_{\text{cache\_read}} + p_{\text{pause}} \cdot P_{\text{in}}\big)}}$$

- **Coherence Bias slider** (*Economy* ↔ *Balanced* ↔ *Deep Coherence*) to trade compaction frequency against long-horizon coherence.
- **Manual (Co-Pilot, default) ↔ Auto (Autopilot)** threshold toggle.
- **Online EMA calibration:** Starts from transparent Day-0 priors and continuously self-calibrates $\Delta$, $p_{\text{pause}}$, output tokens, TTL, and observed **`compactionOutputTokens`** per consumer on `session/event`.
- **Read-only Copy `:floor` YAML helper:** Lists curated Flex `:floor` & cheap compaction models missing from `ctx.llm` with 1-click Copy YAML (zero config-file writes).

### 4. Three UI Modes (`uiMode`)
| Mode | Composer Pill | Right-Sidebar Cockpit | Best For |
|---|:---:|:---:|---|
| `'full'` | Yes | Yes | Coding profiles (`:3080`) |
| `'pill'` | Yes | Hidden | Minimal single-bar monitoring |
| `'headless'` | Hidden | Hidden | Calm studio profiles (`:3088` / The Ivory Tower) — silent background routing & `/health` metering |

---

## Install & Quickstart

```sh
dsh plugin --profile web add dsh-cache-pilot
```

Restart `dsh web`. The **Cache Warmth Pill** appears in the composer dock and **Cache Pilot** appears in the right sidebar guide.

### HTTP Endpoints (Local Host)
| Method & Path | Purpose |
|---|---|
| `GET /api/cache-pilot/health` | Fail-open health probe (`ok`, `uiMode`, `pricingSource`, `observerErrors`, `lastObserverError`) |
| `GET /api/cache-pilot/state` | Live warmth snapshot, session `$`, rolling 72h weekend `$`, callable models, EMA & EOQ optimum |
| `POST /api/cache-pilot/settings` | Fail-loud validated settings update (persisted atomically to `.dsh/storages/dsh-cache-pilot/settings.json`) |
| `POST /api/cache-pilot/sync` | On-demand OpenRouter `/api/v1/models` pricing refresh (6h cache + offline fallback) |

---

## Development & Conformance Gate

```sh
npm install
npm run build                # Builds lib/index.js + lib/core.mjs + lib/client.js + tsc --noEmit
npm test                     # Plain node --test (< 50 ms)
npm run verify:conformance   # Enforces Six DSH/IVT Seam Laws (primeTools=0, zero CSS sidecars, disposers, waterfalls)
```

---

## License

[MIT](./LICENSE) © 2026 Jan (HagbardCeline)
