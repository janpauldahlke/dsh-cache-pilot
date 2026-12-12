# dsh-cache-pilot

KV-cache warmth indicator, smart compaction router, and closed-form EOQ cost-optimum cockpit for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`).

## `v0.1.0` Features (Ring 1)
- **Zero agent tools (`primeTools = 0`)**: Adds 0 tokens to Turn 1.
- **Zero config writes**: All settings, EMA telemetry, and pricing cache live in `.dsh/storages/dsh-cache-pilot/`. Curated `:floor` models are offered via read-only 1-click **Copy YAML**.
- **Three UI modes (`uiMode: 'full' | 'pill' | 'headless'`)**: Full cockpit for coding profiles (`:3080`), minimal dock pill, or silent headless mode for calm studio profiles (`:3088`).
- **Cache-Warmth Pill (`conversation.composer.dock`)**: Green (`<2m30s`) / Amber (`2m30s–4m00s`) / Red (`>4m00s` + live cold-send `$`) / Blue (Local `$0`), plus live Session `$` (Uncached / Cached / Output) and Rolling Weekend `$`.
- **Smart Compaction Router (`llm/stream`, `{ global: true }`, thinking pinned low)**: `smart-auto`, `local-first`, and `pinned` policies with `WeakSet` guard and frozen detached options (coexists cleanly with `dsh-compaction-studio`).
- **Optimum Radial (`sidebar.right.pane.tab`)**: Closed-form EOQ dial with Coherence Bias slider, Manual (Co-Pilot) ↔ Auto (Autopilot) toggle, passive OpenRouter `/api/v1/models` pricing (6h cache + offline fallback), and continuous online EMA calibration on `session/event`.

## Development
```sh
npm install
npm run build
npm test
npm run verify:conformance
```

## License
MIT
