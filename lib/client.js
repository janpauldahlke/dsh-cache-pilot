window.__ModuleLoader__.load({ id: "dsh-cache-pilot", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// src/shared/types.ts
var PLUGIN_NAME = "dsh-cache-pilot";

// src/client/i18n.ts
var import_react = require("react");

// locale/en.json
var en_default = {
  plugin: {
    title: "Cache Pilot",
    description: "KV-cache warmth, smart compaction routing, and EOQ cost optimum"
  },
  warmth: {
    green: "Hot",
    amber: "Cooling",
    red: "Cold",
    blue: "Local $0",
    coldSend: "Cold send",
    warmCompact: "Warm /compact",
    idle: "Idle",
    session: "Session",
    weekend: "Weekend",
    uncached: "Uncached",
    cached: "Cached",
    output: "Output",
    hintHot: "Prefix hot \u2014 steps cost pennies.",
    hintCompactWarm: "Cooling \u2014 run /compact while warm to save.",
    hintCompactCheap: "Likely expired \u2014 compact via cheap model or start fresh.",
    hintContinue: "Expired \u2014 fine to continue below 100k tokens.",
    hintLocal: "Local KV-cache \u2014 $0.00 API cost."
  },
  tier: {
    flex: "Flex :floor",
    standard: "Standard",
    local: "Local $0"
  },
  radial: {
    title: "Optimum Radial (EOQ)",
    manual: "Manual (Co-Pilot)",
    auto: "Auto (Autopilot)",
    threshold: "Active Threshold",
    optimum: "EOQ Optimum",
    coherenceBias: "Coherence Bias",
    economy: "Economy",
    balanced: "Balanced",
    deep: "Deep Coherence",
    per100Steps: "$ / 100 steps",
    perColdPause: "$ / cold pause",
    compactionsPer100: "Compactions / 100"
  },
  router: {
    title: "Smart Compaction Router",
    thinkingPinned: "Thinking pinned low on compaction",
    compactionSpeed: "Compaction speed",
    policy: "Routing Policy",
    smartAuto: "Smart Auto (warm self \u2192 cold cheap)",
    localFirst: "Local-First ($0 GPU \u2192 cloud spillover)",
    pinned: "Pinned (with overflow guard)",
    normalModel: "Normal Model",
    compactionModel: "Cheap Compaction Model",
    localModel: "Local Model",
    autoDetect: "Auto (active session)",
    none: "None configured",
    nextCompaction: "Steer Next Compaction (one-shot)",
    nextAuto: "Policy",
    nextLocal: "Local $0",
    nextCheap: "Cheap",
    nextSelf: "Self"
  },
  guard: {
    title: "Runaway Circuit Breaker",
    trippedBadge: "GUARD",
    trippedTitle: "Runaway Guard Tripped",
    resumeOverride: "Resume (+$5 this turn)",
    enabled: "Active",
    disabled: "Paused",
    turnCap: "Turn Cap ($)",
    sessionCap: "Session Cap ($)"
  },
  catalog: {
    title: "Recommended :floor Models (Read-Only)",
    copyYaml: "Copy YAML",
    copied: "Copied!"
  },
  actions: {
    syncPricing: "Sync Pricing",
    syncing: "Syncing\u2026",
    uiMode: "UI Mode",
    modeFull: "Full Cockpit",
    modePill: "Pill Only",
    modeHeadless: "Headless (Silent)",
    modeOff: "Off"
  }
};

// locale/de.json
var de_default = {
  plugin: {
    title: "Cache Pilot",
    description: "KV-Cache-W\xE4rme, smartes Compaction-Routing und EOQ-Kostenoptimum"
  },
  warmth: {
    green: "Warm",
    amber: "K\xFChlt ab",
    red: "Kalt",
    blue: "Lokal 0 $",
    coldSend: "Kaltstart",
    warmCompact: "Warm /compact",
    idle: "Pause",
    session: "Sitzung",
    weekend: "Wochenende",
    uncached: "Ungecached",
    cached: "Gecached",
    output: "Ausgabe",
    hintHot: "Pr\xE4fix warm \u2014 Schritte kosten nur Centbetr\xE4ge.",
    hintCompactWarm: "K\xFChlt ab \u2014 jetzt warm /compact ausf\xFChren.",
    hintCompactCheap: "Wahrscheinlich abgelaufen \u2014 g\xFCnstig kompaktieren oder neu starten.",
    hintContinue: "Abgelaufen \u2014 unter 100k Tokens problemlos fortsetzbar.",
    hintLocal: "Lokaler KV-Cache \u2014 0,00 $ API-Kosten."
  },
  tier: {
    flex: "Flex :floor",
    standard: "Standard",
    local: "Lokal 0 $"
  },
  radial: {
    title: "Optimum-Radial (EOQ)",
    manual: "Manuell (Co-Pilot)",
    auto: "Auto (Autopilot)",
    threshold: "Aktive Schwelle",
    optimum: "EOQ-Optimum",
    coherenceBias: "Koh\xE4renz-Regler",
    economy: "Sparsam",
    balanced: "Ausgewogen",
    deep: "Tiefe Koh\xE4renz",
    per100Steps: "$ / 100 Schritte",
    perColdPause: "$ / Kaltpause",
    compactionsPer100: "Compactions / 100"
  },
  router: {
    title: "Smarter Compaction-Router",
    thinkingPinned: "Thinking bei Compaction auf niedrig fixiert",
    compactionSpeed: "Compaction-Tempo",
    policy: "Routing-Strategie",
    smartAuto: "Smart Auto (warm selbst \u2192 kalt g\xFCnstig)",
    localFirst: "Lokal zuerst (0 $ GPU \u2192 Cloud-\xDCberlauf)",
    pinned: "Fixiert (mit \xDCberlaufschutz)",
    normalModel: "Standard-Modell",
    compactionModel: "G\xFCnstiges Compaction-Modell",
    localModel: "Lokales Modell",
    autoDetect: "Auto (aktive Sitzung)",
    none: "Keines konfiguriert",
    nextCompaction: "N\xE4chste Compaction steuern (einmalig)",
    nextAuto: "Strategie",
    nextLocal: "Lokal 0 $",
    nextCheap: "G\xFCnstig",
    nextSelf: "Selbst"
  },
  guard: {
    title: "Runaway-Schutzschalter",
    trippedBadge: "STOPP",
    trippedTitle: "Schutzschalter ausgel\xF6st",
    resumeOverride: "Fortsetzen (+5 $ f\xFCr Zug)",
    enabled: "Aktiv",
    disabled: "Pausiert",
    turnCap: "Zug-Limit ($)",
    sessionCap: "Sitzungs-Limit ($)"
  },
  catalog: {
    title: "Empfohlene :floor-Modelle (Nur Lesen)",
    copyYaml: "YAML kopieren",
    copied: "Kopiert!"
  },
  actions: {
    syncPricing: "Preise laden",
    syncing: "L\xE4dt\u2026",
    uiMode: "UI-Modus",
    modeFull: "Voll-Cockpit",
    modePill: "Nur Pill",
    modeHeadless: "Headless (Leise)",
    modeOff: "Aus"
  }
};

// src/client/i18n.ts
var currentLocale = "en";
var listeners = /* @__PURE__ */ new Set();
function normalizeLocale(raw) {
  if (typeof raw === "string" && raw.toLowerCase().startsWith("de")) {
    return "de";
  }
  return "en";
}
function setActiveLocale(raw) {
  const next = normalizeLocale(raw);
  if (next === currentLocale) return;
  currentLocale = next;
  for (const cb of listeners) {
    try {
      cb();
    } catch {
    }
  }
}
function getLocaleDict() {
  return currentLocale === "de" ? de_default : en_default;
}
function useCachePilotLocale() {
  const [loc, setLoc] = (0, import_react.useState)(() => currentLocale);
  (0, import_react.useEffect)(() => {
    const onChange = () => setLoc(currentLocale);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return loc === "de" ? de_default : en_default;
}

// src/client/useCachePilot.ts
var import_react2 = require("react");
var POLL_MS = 5e3;
var buckets = /* @__PURE__ */ new Map();
function computeStateFingerprint(dto) {
  return JSON.stringify({
    ...dto,
    nowMs: 0,
    warmth: { ...dto.warmth, idleSec: 0 }
  });
}
function getBucket(url) {
  let b = buckets.get(url);
  if (!b) {
    b = {
      state: null,
      fingerprint: "",
      loading: true,
      error: null,
      syncing: false,
      subscribers: /* @__PURE__ */ new Set(),
      timer: null,
      inFlight: null
    };
    buckets.set(url, b);
  }
  return b;
}
function notify(b) {
  for (const cb of b.subscribers) {
    try {
      cb();
    } catch {
    }
  }
}
function applyDto(b, dto) {
  const fp = computeStateFingerprint(dto);
  const changed = fp !== b.fingerprint || b.loading || b.error !== null;
  b.state = dto;
  b.fingerprint = fp;
  b.loading = false;
  b.error = null;
  if (changed) notify(b);
}
function pollBucket(url, b) {
  if (b.inFlight) return b.inFlight;
  if (typeof document !== "undefined" && document.hidden && b.state !== null) {
    return Promise.resolve();
  }
  const p = (async () => {
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        cache: "no-store"
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const dto = await res.json();
      applyDto(b, dto);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const changed = b.loading || b.error !== msg;
      b.loading = false;
      b.error = msg;
      if (changed) notify(b);
    } finally {
      b.inFlight = null;
    }
  })();
  b.inFlight = p;
  return p;
}
function useCachePilot(sessionId, options) {
  const stateUrl = sessionId ? `/api/cache-pilot/state?sessionId=${encodeURIComponent(sessionId)}` : "/api/cache-pilot/state";
  const bucket = getBucket(stateUrl);
  const [, setVersion] = (0, import_react2.useState)(0);
  const [nowMs, setNowMs] = (0, import_react2.useState)(() => Date.now());
  const tickMs = options?.tickMs ?? 0;
  (0, import_react2.useEffect)(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    bucket.subscribers.add(onUpdate);
    if (bucket.subscribers.size === 1) {
      void pollBucket(stateUrl, bucket);
      bucket.timer = setInterval(() => {
        void pollBucket(stateUrl, bucket);
      }, POLL_MS);
    } else if (bucket.state === null) {
      void pollBucket(stateUrl, bucket);
    }
    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void pollBucket(stateUrl, bucket);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      bucket.subscribers.delete(onUpdate);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (bucket.subscribers.size === 0 && bucket.timer !== null) {
        clearInterval(bucket.timer);
        bucket.timer = null;
      }
    };
  }, [bucket, stateUrl]);
  (0, import_react2.useEffect)(() => {
    if (!tickMs || tickMs <= 0) return;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (bucket.state?.activeSession?.lastRequestAt != null) {
        setNowMs(Date.now());
      }
    }, tickMs);
    return () => clearInterval(id);
  }, [bucket, tickMs]);
  const refresh = (0, import_react2.useCallback)(() => pollBucket(stateUrl, bucket), [stateUrl, bucket]);
  const updateSettings = (0, import_react2.useCallback)(
    async (patch) => {
      try {
        const url = sessionId ? `/api/cache-pilot/settings?sessionId=${encodeURIComponent(sessionId)}` : "/api/cache-pilot/settings";
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json"
          },
          body: JSON.stringify(patch)
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(errBody?.error ?? `HTTP ${res.status}`);
        }
        const dto = await res.json();
        applyDto(bucket, dto);
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err);
        notify(bucket);
      }
    },
    [bucket, sessionId]
  );
  const syncPricing = (0, import_react2.useCallback)(
    async (force = true) => {
      bucket.syncing = true;
      notify(bucket);
      try {
        await fetch("/api/cache-pilot/sync", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ force })
        });
        await pollBucket(stateUrl, bucket);
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err);
      } finally {
        bucket.syncing = false;
        notify(bucket);
      }
    },
    [bucket, stateUrl]
  );
  const overrideGuard = (0, import_react2.useCallback)(
    async (extraUsd = 5) => {
      try {
        const url = sessionId ? `/api/cache-pilot/guard/override?sessionId=${encodeURIComponent(sessionId)}` : "/api/cache-pilot/guard/override";
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ sessionId: sessionId ?? void 0, extraUsd })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const dto = await res.json();
        applyDto(bucket, dto);
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err);
        notify(bucket);
      }
    },
    [bucket, sessionId]
  );
  const setNextCompactionOverride = (0, import_react2.useCallback)(
    async (mode) => {
      try {
        const url = sessionId ? `/api/cache-pilot/compaction-override?sessionId=${encodeURIComponent(sessionId)}` : "/api/cache-pilot/compaction-override";
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ mode })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const dto = await res.json();
        applyDto(bucket, dto);
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err);
        notify(bucket);
      }
    },
    [bucket, sessionId]
  );
  return {
    state: bucket.state,
    loading: bucket.loading,
    error: bucket.error,
    nowMs,
    syncing: bucket.syncing,
    refresh,
    updateSettings,
    syncPricing,
    overrideGuard,
    setNextCompactionOverride
  };
}

// src/client/CacheWarmthPill.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var DOT_COLOR = {
  green: "#16a34a",
  amber: "#d97706",
  red: "#dc2626",
  blue: "#2563eb"
};
function formatUsd(n) {
  if (!Number.isFinite(n) || n <= 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}
function formatIdle(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m${s}s` : `${m}m`;
}
function CacheWarmthPill({ onOpen, sessionId }) {
  const t = useCachePilotLocale();
  const { state, nowMs } = useCachePilot(sessionId, { tickMs: 5e3 });
  if (!state) return null;
  if (state.settings.uiMode === "headless" || state.settings.uiMode === "off") return null;
  const { warmth, activeSession, rollingWeekendUsd, settings, guard } = state;
  const isTripped = Boolean(guard?.tripped);
  const liveIdleSec = activeSession?.lastRequestAt != null ? Math.max(warmth.idleSec, Math.floor((nowMs - activeSession.lastRequestAt) / 1e3)) : warmth.idleSec;
  let liveState = warmth.state;
  if (liveState !== "blue" && activeSession?.lastRequestAt != null) {
    if (liveIdleSec >= settings.warmRedSec) liveState = "red";
    else if (liveIdleSec >= settings.warmAmberSec) liveState = "amber";
  }
  const dot = DOT_COLOR[liveState];
  const stateLabel = t.warmth[liveState];
  const sessionUsd = activeSession?.totalCostUsd ?? 0;
  const tierShort = warmth.tier === "flex" ? ":floor" : warmth.tier === "local" ? "Local" : "Std";
  const hintText = warmth.actionHint === "hot" ? t.warmth.hintHot : warmth.actionHint === "compact-warm" ? t.warmth.hintCompactWarm : warmth.actionHint === "compact-cheap" ? t.warmth.hintCompactCheap : warmth.actionHint === "local" ? t.warmth.hintLocal : t.warmth.hintContinue;
  const tooltipLines = [
    `${t.plugin.title} \xB7 ${stateLabel} (${formatIdle(liveIdleSec)}) \xB7 ${t.tier[warmth.tier]}`,
    `${t.warmth.session}: ${formatUsd(sessionUsd)} (${t.warmth.uncached} ${formatUsd(activeSession?.uncachedCostUsd ?? 0)} / ${t.warmth.cached} ${formatUsd(activeSession?.cachedCostUsd ?? 0)} / ${t.warmth.output} ${formatUsd(activeSession?.outputCostUsd ?? 0)})`,
    `${t.warmth.weekend}: ${formatUsd(rollingWeekendUsd)} / $${settings.weekendBudgetUsd.toFixed(0)}`,
    liveState === "red" && warmth.coldSendUsd > 0 ? `${t.warmth.coldSend}: ~${formatUsd(warmth.coldSendUsd)}` : liveState === "amber" && warmth.warmCompactUsd > 0 ? `${t.warmth.warmCompact}: ~${formatUsd(warmth.warmCompactUsd)}` : "",
    isTripped && guard?.tripped ? `${t.guard.trippedTitle}: ${guard.tripped.message}` : "",
    hintText
  ].filter(Boolean);
  const extraTag = liveState === "red" && warmth.coldSendUsd > 0 ? ` \xB7 ${formatUsd(warmth.coldSendUsd)}` : liveState === "amber" && warmth.warmCompactUsd > 0 ? ` \xB7 ~${formatUsd(warmth.warmCompactUsd)}` : "";
  const canOpenPane = settings.uiMode === "full";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "button",
    {
      type: "button",
      onClick: canOpenPane ? onOpen : void 0,
      title: tooltipLines.join("\n"),
      "aria-label": `${t.plugin.title}: ${stateLabel} ${formatUsd(sessionUsd)}`,
      "data-cache-pilot-pill": liveState,
      style: {
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        padding: "1px 8px",
        borderRadius: 999,
        border: isTripped ? "1px solid #dc2626" : "1px solid color-mix(in srgb, currentColor 22%, transparent)",
        background: isTripped ? "color-mix(in srgb, #dc2626 16%, transparent)" : "color-mix(in srgb, currentColor 6%, transparent)",
        color: "inherit",
        fontVariantNumeric: "tabular-nums",
        cursor: canOpenPane ? "pointer" : "default"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "span",
          {
            "aria-hidden": true,
            style: {
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: isTripped ? "#dc2626" : dot,
              display: "inline-block",
              boxShadow: isTripped ? "0 0 6px #dc2626" : liveState === "green" || liveState === "blue" ? `0 0 5px ${dot}` : "none",
              flexShrink: 0
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isTripped ? t.guard.trippedBadge : stateLabel }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { opacity: 0.72 }, children: formatUsd(sessionUsd) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.58, fontSize: 10.5 }, children: [
          tierShort,
          extraTag
        ] })
      ]
    }
  );
}

// src/client/CockpitPane.tsx
var import_react4 = require("react");

// src/client/OptimumRadial.tsx
var import_react3 = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
var DIAL_MIN = 48e3;
var DIAL_MAX = 5e5;
function polar(cx, cy, r, angleDeg) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}
function arcPath(cx, cy, r, startDeg, endDeg) {
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}
function tokensToAngle(tokens) {
  const ratio = Math.min(1, Math.max(0, (tokens - DIAL_MIN) / (DIAL_MAX - DIAL_MIN)));
  return -120 + ratio * 240;
}
function fmtK(tokens) {
  return `${Math.round(tokens / 1e3)}k`;
}
function OptimumRadial({
  optimum,
  settings,
  currentContextTokens,
  onUpdateSettings
}) {
  const t = useCachePilotLocale();
  const [draftThreshold, setDraftThreshold] = (0, import_react3.useState)(settings.manualThresholdTokens);
  const [draftBias, setDraftBias] = (0, import_react3.useState)(settings.coherenceBias);
  const debounceRef = (0, import_react3.useRef)(null);
  (0, import_react3.useEffect)(() => {
    setDraftThreshold(settings.manualThresholdTokens);
  }, [settings.manualThresholdTokens]);
  (0, import_react3.useEffect)(() => {
    setDraftBias(settings.coherenceBias);
  }, [settings.coherenceBias]);
  (0, import_react3.useEffect)(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);
  const schedulePatch = (patch) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      onUpdateSettings(patch);
    }, 150);
  };
  const cx = 110;
  const cy = 92;
  const r = 68;
  const isAuto = settings.controlMode === "auto";
  const displayedActiveTokens = isAuto ? optimum.optimumTokens : draftThreshold;
  const optAngle = tokensToAngle(optimum.optimumTokens);
  const activeAngle = tokensToAngle(displayedActiveTokens);
  const ctxAngle = tokensToAngle(Math.max(DIAL_MIN, currentContextTokens));
  const optNeedle = polar(cx, cy, r - 6, optAngle);
  const activeMarker = polar(cx, cy, r + 6, activeAngle);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "section",
    {
      style: {
        border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
        borderRadius: 10,
        padding: 12,
        background: "color-mix(in srgb, currentColor 3%, transparent)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { style: { fontSize: 12.5 }, children: t.radial.title }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              style: {
                fontSize: 10.5,
                padding: "2px 7px",
                borderRadius: 999,
                border: "1px solid color-mix(in srgb, currentColor 20%, transparent)",
                opacity: 0.85
              },
              children: optimum.confidenceLabel
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { display: "flex", justifyContent: "center" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "svg",
          {
            viewBox: "0 0 220 148",
            width: "220",
            height: "148",
            role: "img",
            "aria-label": `${t.radial.title}: ${t.radial.optimum} ${fmtK(optimum.optimumTokens)}, ${t.radial.threshold} ${fmtK(optimum.activeThresholdTokens)}`,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "path",
                {
                  d: arcPath(cx, cy, r, -120, 120),
                  fill: "none",
                  stroke: "currentColor",
                  strokeOpacity: 0.18,
                  strokeWidth: 10,
                  strokeLinecap: "round"
                }
              ),
              currentContextTokens > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "path",
                {
                  d: arcPath(cx, cy, r, -120, Math.max(-116, ctxAngle)),
                  fill: "none",
                  stroke: "#2563eb",
                  strokeWidth: 10,
                  strokeLinecap: "round"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "line",
                {
                  x1: cx,
                  y1: cy,
                  x2: optNeedle.x,
                  y2: optNeedle.y,
                  stroke: "#16a34a",
                  strokeWidth: 2.6,
                  strokeLinecap: "round"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("circle", { cx, cy, r: 4, fill: "currentColor" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "circle",
                {
                  cx: activeMarker.x,
                  cy: activeMarker.y,
                  r: 4.5,
                  fill: isAuto ? "#16a34a" : "#d97706"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "text",
                {
                  x: cx,
                  y: cy + 26,
                  textAnchor: "middle",
                  fill: "currentColor",
                  style: { fontSize: 18, fontWeight: 700, fontVariantNumeric: "tabular-nums" },
                  children: fmtK(displayedActiveTokens)
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "text",
                {
                  x: cx,
                  y: cy + 42,
                  textAnchor: "middle",
                  fill: "currentColor",
                  fillOpacity: 0.7,
                  style: { fontSize: 10.5 },
                  children: [
                    t.radial.optimum,
                    ": ",
                    fmtK(optimum.optimumTokens)
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("text", { x: 24, y: 142, fill: "currentColor", fillOpacity: 0.65, style: { fontSize: 10 }, children: "48k" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("text", { x: 174, y: 142, fill: "currentColor", fillOpacity: 0.65, style: { fontSize: 10 }, children: "500k" })
            ]
          }
        ) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 6, marginTop: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              onClick: () => onUpdateSettings({ controlMode: "manual" }),
              "aria-pressed": !isAuto,
              style: {
                flex: 1,
                padding: "5px 8px",
                fontSize: 11.5,
                fontWeight: !isAuto ? 700 : 500,
                borderRadius: 6,
                cursor: "pointer",
                border: "1px solid color-mix(in srgb, currentColor 24%, transparent)",
                background: !isAuto ? "color-mix(in srgb, currentColor 14%, transparent)" : "transparent",
                color: "inherit"
              },
              children: t.radial.manual
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              onClick: () => onUpdateSettings({ controlMode: "auto" }),
              "aria-pressed": isAuto,
              style: {
                flex: 1,
                padding: "5px 8px",
                fontSize: 11.5,
                fontWeight: isAuto ? 700 : 500,
                borderRadius: 6,
                cursor: "pointer",
                border: "1px solid color-mix(in srgb, currentColor 24%, transparent)",
                background: isAuto ? "color-mix(in srgb, currentColor 14%, transparent)" : "transparent",
                color: "inherit"
              },
              children: t.radial.auto
            }
          )
        ] }),
        !isAuto && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { style: { display: "block", marginTop: 10, fontSize: 11.5 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", marginBottom: 3 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t.radial.threshold }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { style: { fontVariantNumeric: "tabular-nums" }, children: fmtK(draftThreshold) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "range",
              min: 48e3,
              max: 5e5,
              step: 8e3,
              value: draftThreshold,
              onChange: (e) => {
                const v = Number(e.target.value);
                setDraftThreshold(v);
                schedulePatch({ manualThresholdTokens: v });
              },
              style: { width: "100%" }
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { style: { display: "block", marginTop: 10, fontSize: 11.5 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", marginBottom: 3 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t.radial.coherenceBias }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { opacity: 0.78 }, children: draftBias < 0.33 ? t.radial.economy : draftBias > 0.67 ? t.radial.deep : t.radial.balanced })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "range",
              min: 0,
              max: 1,
              step: 0.05,
              value: draftBias,
              onChange: (e) => {
                const v = Number(e.target.value);
                setDraftBias(v);
                schedulePatch({ coherenceBias: v });
              },
              style: { width: "100%" }
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 6,
              marginTop: 10,
              textAlign: "center",
              fontVariantNumeric: "tabular-nums"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "div",
                {
                  style: {
                    padding: "6px 4px",
                    borderRadius: 6,
                    background: "color-mix(in srgb, currentColor 5%, transparent)"
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 10, opacity: 0.7 }, children: t.radial.per100Steps }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { style: { fontSize: 12.5 }, children: [
                      "$",
                      optimum.costPer100StepsUsd.toFixed(2)
                    ] })
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "div",
                {
                  style: {
                    padding: "6px 4px",
                    borderRadius: 6,
                    background: "color-mix(in srgb, currentColor 5%, transparent)"
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 10, opacity: 0.7 }, children: t.radial.perColdPause }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { style: { fontSize: 12.5 }, children: [
                      "$",
                      optimum.costPerColdPauseUsd.toFixed(2)
                    ] })
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "div",
                {
                  style: {
                    padding: "6px 4px",
                    borderRadius: 6,
                    background: "color-mix(in srgb, currentColor 5%, transparent)"
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 10, opacity: 0.7 }, children: t.radial.compactionsPer100 }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { style: { fontSize: 12.5 }, children: optimum.compactionsPer100Steps.toFixed(1) })
                  ]
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: { margin: "8px 0 0", fontSize: 11, lineHeight: 1.4, opacity: 0.8 }, children: optimum.rationale })
      ]
    }
  );
}

// src/client/CockpitPane.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function fmtUsd(n) {
  if (!Number.isFinite(n) || n <= 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}
function CockpitPane({ sessionId }) {
  const t = useCachePilotLocale();
  const {
    state,
    loading,
    error,
    syncing,
    updateSettings,
    syncPricing,
    overrideGuard,
    setNextCompactionOverride
  } = useCachePilot(sessionId);
  const [copiedId, setCopiedId] = (0, import_react4.useState)(null);
  const handleCopy = async (id, snippet) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => prev === id ? null : prev), 1800);
    } catch {
    }
  };
  if (loading && !state) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { padding: 14, fontSize: 12.5, opacity: 0.75 }, children: [
      t.plugin.title,
      "\u2026"
    ] });
  }
  if (!state) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { padding: 14, fontSize: 12.5 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: t.plugin.title }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { style: { opacity: 0.75 }, children: error ?? "Unavailable" })
    ] });
  }
  const {
    settings,
    activeSession,
    warmth,
    rollingWeekendUsd,
    ema,
    optimum,
    guard,
    nextCompactionOverride,
    callableModels,
    missingRecommendations
  } = state;
  const weekendPct = Math.min(100, Math.round(rollingWeekendUsd / Math.max(1, settings.weekendBudgetUsd) * 100));
  const selectStyle = {
    width: "100%",
    padding: "5px 7px",
    borderRadius: 6,
    border: "1px solid color-mix(in srgb, currentColor 24%, transparent)",
    background: "transparent",
    color: "inherit",
    fontSize: 12,
    marginTop: 3
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "div",
    {
      style: {
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        fontSize: 12,
        color: "inherit"
      },
      children: [
        guard?.tripped && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "section",
          {
            role: "alert",
            style: {
              border: "1px solid #dc2626",
              borderRadius: 10,
              padding: 12,
              background: "color-mix(in srgb, #dc2626 12%, transparent)",
              display: "flex",
              flexDirection: "column",
              gap: 8
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12.5, color: "#dc2626" }, children: t.guard.trippedTitle }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 11.5 }, children: guard.tripped.message }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  onClick: () => void overrideGuard(5),
                  style: {
                    alignSelf: "flex-start",
                    padding: "5px 10px",
                    fontSize: 11.5,
                    fontWeight: 600,
                    borderRadius: 6,
                    cursor: "pointer",
                    border: "1px solid #dc2626",
                    background: "#dc2626",
                    color: "#ffffff"
                  },
                  children: t.guard.resumeOverride
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "section",
          {
            style: {
              border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
              borderRadius: 10,
              padding: 12,
              background: "color-mix(in srgb, currentColor 3%, transparent)"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 13 }, children: t.plugin.title }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "button",
                  {
                    type: "button",
                    disabled: syncing,
                    onClick: () => void syncPricing(true),
                    style: {
                      padding: "3px 8px",
                      fontSize: 11,
                      borderRadius: 6,
                      cursor: syncing ? "wait" : "pointer",
                      border: "1px solid color-mix(in srgb, currentColor 24%, transparent)",
                      background: "color-mix(in srgb, currentColor 6%, transparent)",
                      color: "inherit"
                    },
                    children: syncing ? t.actions.syncing : t.actions.syncPricing
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "div",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                    fontVariantNumeric: "tabular-nums"
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 10.5, opacity: 0.7 }, children: t.warmth.session }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 15 }, children: fmtUsd(activeSession?.totalCostUsd ?? 0) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { fontSize: 10, opacity: 0.7 }, children: [
                        t.warmth.uncached,
                        " ",
                        fmtUsd(activeSession?.uncachedCostUsd ?? 0),
                        " \xB7 ",
                        t.warmth.cached,
                        " ",
                        fmtUsd(activeSession?.cachedCostUsd ?? 0),
                        " \xB7 ",
                        t.warmth.output,
                        " ",
                        fmtUsd(activeSession?.outputCostUsd ?? 0)
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 10.5, opacity: 0.7 }, children: t.warmth.weekend }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("strong", { style: { fontSize: 15 }, children: [
                        fmtUsd(rollingWeekendUsd),
                        " ",
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { style: { fontSize: 11, opacity: 0.65 }, children: [
                          "/ $",
                          settings.weekendBudgetUsd
                        ] })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                        "div",
                        {
                          style: {
                            height: 5,
                            marginTop: 4,
                            borderRadius: 999,
                            background: "color-mix(in srgb, currentColor 14%, transparent)",
                            overflow: "hidden"
                          },
                          children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                            "div",
                            {
                              style: {
                                width: `${weekendPct}%`,
                                height: "100%",
                                background: weekendPct > 85 ? "#dc2626" : "#16a34a"
                              }
                            }
                          )
                        }
                      )
                    ] })
                  ]
                }
              ),
              warmth.state === "red" && warmth.coldSendUsd > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "div",
                {
                  style: {
                    marginTop: 8,
                    padding: "6px 8px",
                    borderRadius: 6,
                    border: "1px solid #dc2626",
                    fontSize: 11.5
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("strong", { children: [
                      t.warmth.coldSend,
                      ": ~",
                      fmtUsd(warmth.coldSendUsd)
                    ] }),
                    " \u2014 ",
                    t.warmth.hintCompactCheap
                  ]
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          OptimumRadial,
          {
            optimum,
            settings,
            currentContextTokens: activeSession?.lastContextTokens ?? 0,
            onUpdateSettings: (patch) => void updateSettings(patch)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "section",
          {
            style: {
              border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
              borderRadius: 10,
              padding: 12,
              background: "color-mix(in srgb, currentColor 3%, transparent)",
              display: "flex",
              flexDirection: "column",
              gap: 8
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12.5 }, children: t.router.title }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 10.5, opacity: 0.7 }, children: t.router.thinkingPinned }),
                ema.compactionDurationSec != null && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { fontSize: 10.5, opacity: 0.78, marginTop: 2, fontVariantNumeric: "tabular-nums" }, children: [
                  t.router.compactionSpeed,
                  ": ~",
                  ema.compactionDurationSec.toFixed(1),
                  "s",
                  ema.compactionTokPerSec != null ? ` (${Math.round(ema.compactionTokPerSec)} tok/s)` : ""
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11.5 }, children: [
                t.router.policy,
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "select",
                  {
                    value: settings.policy,
                    onChange: (e) => void updateSettings({ policy: e.target.value }),
                    style: selectStyle,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "smart-auto", children: t.router.smartAuto }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "local-first", children: t.router.localFirst }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "pinned", children: t.router.pinned })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: { fontSize: 11.5 }, children: t.router.nextCompaction }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }, children: [
                  ["auto", t.router.nextAuto],
                  ["local", t.router.nextLocal],
                  ["cheap", t.router.nextCheap],
                  ["self", t.router.nextSelf]
                ].map(([mode, label]) => {
                  const active = (nextCompactionOverride ?? "auto") === mode;
                  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                    "button",
                    {
                      type: "button",
                      onClick: () => void setNextCompactionOverride(mode),
                      style: {
                        padding: "4px 6px",
                        fontSize: 11,
                        fontWeight: active ? 700 : 500,
                        borderRadius: 6,
                        cursor: "pointer",
                        border: active ? "1px solid #2563eb" : "1px solid color-mix(in srgb, currentColor 22%, transparent)",
                        background: active ? "color-mix(in srgb, #2563eb 18%, transparent)" : "transparent",
                        color: "inherit"
                      },
                      children: label
                    },
                    mode
                  );
                }) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11.5 }, children: [
                t.router.normalModel,
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "select",
                  {
                    value: settings.normalModelId,
                    onChange: (e) => void updateSettings({ normalModelId: e.target.value }),
                    style: selectStyle,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: t.router.autoDetect }),
                      callableModels.map((m) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: m.id, children: m.label }, m.id))
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11.5 }, children: [
                t.router.compactionModel,
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "select",
                  {
                    value: settings.compactionModelId,
                    onChange: (e) => void updateSettings({ compactionModelId: e.target.value }),
                    style: selectStyle,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: t.router.none }),
                      callableModels.map((m) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: m.id, children: m.label }, m.id))
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11.5 }, children: [
                t.router.localModel,
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "select",
                  {
                    value: settings.localModelId,
                    onChange: (e) => void updateSettings({ localModelId: e.target.value }),
                    style: selectStyle,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: t.router.none }),
                      callableModels.filter((m) => m.isLocal).map((m) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: m.id, children: m.label }, m.id))
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11.5 }, children: [
                t.actions.uiMode,
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "select",
                  {
                    value: settings.uiMode,
                    onChange: (e) => void updateSettings({ uiMode: e.target.value }),
                    style: selectStyle,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "full", children: t.actions.modeFull }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "pill", children: t.actions.modePill }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "headless", children: t.actions.modeHeadless }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "off", children: t.actions.modeOff })
                    ]
                  }
                )
              ] })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "section",
          {
            style: {
              border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
              borderRadius: 10,
              padding: 12,
              background: "color-mix(in srgb, currentColor 3%, transparent)",
              display: "flex",
              flexDirection: "column",
              gap: 8
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12.5 }, children: t.guard.title }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "button",
                  {
                    type: "button",
                    onClick: () => void updateSettings({ guardEnabled: !settings.guardEnabled }),
                    style: {
                      padding: "3px 8px",
                      fontSize: 11,
                      fontWeight: 600,
                      borderRadius: 6,
                      cursor: "pointer",
                      border: settings.guardEnabled ? "1px solid #16a34a" : "1px solid color-mix(in srgb, currentColor 24%, transparent)",
                      background: settings.guardEnabled ? "color-mix(in srgb, #16a34a 15%, transparent)" : "transparent",
                      color: "inherit"
                    },
                    children: settings.guardEnabled ? t.guard.enabled : t.guard.disabled
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11 }, children: [
                  t.guard.turnCap,
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                    "input",
                    {
                      type: "number",
                      min: 0,
                      max: 1e3,
                      step: 1,
                      value: settings.maxTurnSpendUsd,
                      onChange: (e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 0 && v <= 1e3) {
                          void updateSettings({ maxTurnSpendUsd: v });
                        }
                      },
                      style: selectStyle
                    }
                  )
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: { fontSize: 11 }, children: [
                  t.guard.sessionCap,
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                    "input",
                    {
                      type: "number",
                      min: 0,
                      max: 1e4,
                      step: 1,
                      value: settings.maxSessionSpendUsd,
                      onChange: (e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 0 && v <= 1e4) {
                          void updateSettings({ maxSessionSpendUsd: v });
                        }
                      },
                      style: selectStyle
                    }
                  )
                ] })
              ] })
            ]
          }
        ),
        missingRecommendations.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "section",
          {
            style: {
              border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
              borderRadius: 10,
              padding: 12,
              background: "color-mix(in srgb, currentColor 3%, transparent)",
              display: "flex",
              flexDirection: "column",
              gap: 8
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { style: { fontSize: 12 }, children: t.catalog.title }),
              missingRecommendations.map((rec) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "div",
                {
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 8px",
                    borderRadius: 6,
                    background: "color-mix(in srgb, currentColor 4%, transparent)"
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { style: { minWidth: 0 }, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontWeight: 600, fontSize: 11.5 }, children: rec.label }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 10.5, opacity: 0.72 }, children: rec.notes })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                      "button",
                      {
                        type: "button",
                        onClick: () => void handleCopy(rec.id, rec.yamlSnippet),
                        style: {
                          flexShrink: 0,
                          padding: "4px 8px",
                          fontSize: 11,
                          fontWeight: 600,
                          borderRadius: 6,
                          cursor: "pointer",
                          border: "1px solid color-mix(in srgb, currentColor 24%, transparent)",
                          background: "transparent",
                          color: "inherit"
                        },
                        children: copiedId === rec.id ? t.catalog.copied : t.catalog.copyYaml
                      }
                    )
                  ]
                },
                rec.id
              ))
            ]
          }
        )
      ]
    }
  );
}

// src/client/index.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var TAB_ID = PLUGIN_NAME;
var TAB_KIND = "cache-pilot";
var name = PLUGIN_NAME;
var inject = ["slots", "sidebarRight", "sidebarRightTabs"];
function CachePilotIcon({ size = 16 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("path", { d: "M4.93 19.07A10 10 0 1 1 19.07 19.07" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("path", { d: "M12 12l4.2-4.2" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("circle", { cx: 12, cy: 12, r: 1.6, fill: "currentColor", stroke: "none" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("path", { d: "M8 17h8" })
      ]
    }
  );
}
function TabTitle() {
  const t = useCachePilotLocale();
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t.plugin.title });
}
function apply(ctx) {
  if (typeof ctx.inject === "function") {
    ctx.inject(["locale"], (innerCtx) => {
      const locale = innerCtx.locale;
      if (!locale || typeof locale.getSnapshot !== "function") return;
      setActiveLocale(locale.getSnapshot()?.active);
      if (typeof locale.subscribe === "function") {
        const unsub = locale.subscribe(() => {
          setActiveLocale(locale.getSnapshot()?.active);
        });
        innerCtx.effect(() => unsub, `${PLUGIN_NAME}: locale subscription`);
      }
    });
  }
  const disposers = [];
  if (ctx.sidebarRightTabs && typeof ctx.sidebarRightTabs.register === "function") {
    const definition = {
      id: TAB_ID,
      kind: TAB_KIND,
      title: () => getLocaleDict().plugin.title,
      guide: [
        {
          id: TAB_KIND,
          order: 310,
          title: () => getLocaleDict().plugin.title,
          description: () => getLocaleDict().plugin.description,
          icon: CachePilotIcon
        }
      ]
    };
    disposers.push(ctx.sidebarRightTabs.register(definition));
  }
  if (ctx.slots && typeof ctx.slots.register === "function") {
    const registerIn = (slotName, reg) => {
      if (typeof ctx.slots?.inject === "function") {
        return ctx.slots.inject(slotName, reg);
      }
      return reg();
    };
    disposers.push(
      registerIn(
        "sidebar.right.pane.tab",
        () => ctx.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID }, CockpitPane)
      )
    );
    disposers.push(
      registerIn(
        "sidebar.right.pane.tab.title",
        () => ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, TabTitle)
      )
    );
    const DockSeat = (props) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      CacheWarmthPill,
      {
        sessionId: typeof props?.sessionId === "string" && props.sessionId.trim() ? props.sessionId.trim() : null,
        onOpen: () => ctx.sidebarRight?.openTab(TAB_KIND)
      }
    );
    disposers.push(
      registerIn(
        "conversation.composer.dock",
        () => ctx.slots.register({ name: "conversation.composer.dock", id: TAB_KIND, order: -8 }, DockSeat)
      )
    );
  }
  ctx.effect(
    () => () => {
      for (const d of disposers.reverse()) {
        try {
          d();
        } catch {
        }
      }
    },
    `${PLUGIN_NAME}: client slots`
  );
}
return module.exports; } });
//# sourceMappingURL=client.js.map
