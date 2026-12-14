# CR-CP-01: Runaway Cost, Cache-Collapse & `image/offload` Circuit Breaker

- **ID:** `CR-CP-01`
- **Priority:** **P0 (Emergency Brake — Ship First)**
- **Date:** 2026-12-14
- **Target Repo:** `dsh-cache-pilot`
- **Incident Reference:** `issue-2026-12-14T00-03-48-236Z-p0-read-image-history-eviction-b` (+ addendum `issue-2026-12-14T00-05-42-162Z`)
- **Status:** Implemented (`v0.2.0`, commit `23ed344`)

---

## 1. Problem Statement & Forensic Evidence

On 2026-12-13/14, bulk photo tagging (`34` Fundus media items via `read_image`) inside a ~405k-token authoring session triggered `IMAGE_OFFLOAD_REQUIRED` in `deepseek-harness` (`llm-pi-ai` `maxRequestImageBytes = 20 MiB`). Each offload event rewrote earlier `tool/result` messages in-place, producing two severe failure modes:

1. **Cloud Runaway Spend (Opus 5.5 via OpenRouter):**
   - Prefix KV cache collapsed from **~405k–421k cached → 12,924 cached** (system prompt only) on **15 of 22** consecutive steps.
   - Each single tool call billed **$1.97–$2.35** (full uncached 401k–458k input + cache-write surcharge).
   - Because offloaded images disappeared from context, the model re-called `read_image` on identical `sha256` paths 3–4× in a loop, burning **$36.16–$46** in 17 minutes.
2. **Local GPU Lockup (`llama-server`):**
   - The same mid-prefix mutation dropped LCP similarity to `f_sim_best = 0.617`.
   - Re-evaluating the mutated tail with retained image embeddings collapsed prompt eval from **`2,402 tok/s` → `52 tok/s`** (`280s` for `14,658` tokens until cancelled).

Because `dsh-cache-pilot` already sits on both `session/event` and `llm/stream` (`{ global: true }`) with zero Turn-1 tool-token tax, it is the highest-leverage place to install a **runtime circuit breaker** that protects every profile (`:3080`, `:3088`, cloud, and local) without requiring upstream forks.

---

## 2. Target Files & Seams

- `src/host/index.ts` — `session/event` passive observer (usage, `user/message`, `tool/call`, `image/offload`) and `llm/stream` global pre-dispatch interceptor
- `src/core/config.ts` — guard threshold settings + validation
- `src/core/cache-state.ts` (or new `src/core/guard.ts`) — pure, hermetic state machine for all 4 circuit-breaker triggers
- `src/host/store.ts` — per-session turn-spend / offload / `read_image` counters and tripped state
- `src/host/routes.ts` — `POST /api/cache-pilot/guard/override` (1-click human escape hatch) + expose guard state in `GET /api/cache-pilot/state`
- `src/client/` — `CacheWarmthPill` & `CockpitPane` tripped alert banner + 1-click **"Allow +$5 / Resume this turn"** action

---

## 3. Scope & Acceptance Criteria

Evaluate all triggers passively on `session/event` and enforce **synchronously inside `llm/stream` before calling `next()`**:

### Trigger A — Hard Turn & Session Spend Cap (Safety Net)
- Configurable `maxTurnSpendUsd` (default: `$3.00`, `0` = disabled) and `maxSessionSpendUsd` (default: `$15.00`, `0` = disabled).
- Turn spend resets on each new `user/message` event.
- If `turnSpendUsd >= maxTurnSpendUsd` or `sessionSpendUsd >= maxSessionSpendUsd`, trip before the next LLM dispatch.

### Trigger B — `image/offload` Prefix-Shred Detector
- Observe `image/offload` events in `session/event`.
- **Paid cloud route** with `lastContextTokens >= 80_000`: trip immediately after `>= 1` `image/offload` event in the current turn (stops the $2+/step cascade before the next uncached call).
- **Any route (including local `llama-server`)**: trip after `>= 2` `image/offload` events in the same turn (prevents repeated 5-minute vision re-prefill lockups).

### Trigger C — Generic Cache-Collapse Detector (Prefix-Mutation Guard)
- If the previous step had `context >= 100_000` and `cacheHitRatio >= 0.70`, and **2 consecutive steps** drop to `cacheHitRatio < 0.25` with `uncachedInputTokens >= 100_000`:
  - **Exclude** legitimate cold transitions: cold pauses (`idleSec >= warmRedSec`), `/compact` steps (`isCompaction`), and `modelSwitched`.
  - Otherwise, trip the breaker with reason `cache_collapse` (catches *any* future mid-prefix mutation bug, not just images).

### Trigger D — Duplicate `read_image` Loop Detector
- Observe `tool/call` events for `read_image` per turn (`Map<file_path, count>`).
- Trip before the next LLM dispatch if:
  - the same `file_path` is requested `>= 2` times in the same turn, **OR**
  - total `read_image` calls in one turn exceed `8` on a paid route with `lastContextTokens >= 100_000`.

---

## 4. Red-Team & Safety Requirements

1. **Non-Retryable Abort:** The error thrown when `llm/stream` trips **must not** be classified as retryable by `dsh`'s `retryPolicy` (verify it does not trigger 5× automatic retries).
2. **Clear Actionable Message:** Error message surfaced to the user/chat must state *which* trigger tripped, exact numbers (e.g. `Turn spend $3.42 >= $3.00` or `Cache hit collapsed 96% -> 3% on 405k tokens after image/offload`), and how to override or `/compact`.
3. **Human Escape Hatch:** `POST /api/cache-pilot/guard/override` grants a scoped turn override (e.g., `+$5.00` turn budget and clears the current turn's trip flag) without disabling the guard globally.
4. **Headless Profile Protection:** When `uiMode === 'headless'` (e.g. Ivory Tower `:3088`), the circuit breaker **must stay active**. Only `uiMode === 'off'` disables it.
5. **Zero Tool-Token Tax:** Maintain `primeTools = 0` and pass `npm run verify:conformance`.

---

## 5. Verification Plan

- Pure unit tests (`node --test`) in `test/guard.test.mjs` covering:
  - Each of Triggers A, B, C, D tripping at exact thresholds.
  - Non-false-positives for Trigger C on cold pause (`idleSec >= warmRedSec`), compaction (`isCompaction`), and model switch.
  - Turn reset on `user/message` and scoped override via `overrideTurn()`.
  - Non-retryable rejection path inside the `llm/stream` interceptor.
  - `headless` mode still enforcing guards; `off` mode bypassing them.
- Full `npm run build && npm test && npm run verify:conformance`.
