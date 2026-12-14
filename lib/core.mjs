// src/shared/types.ts
var PLUGIN_NAME = "dsh-cache-pilot";
var PLUGIN_VERSION = "0.2.0";

// src/core/config.ts
var UI_MODES = ["off", "headless", "pill", "full"];
var COMPACTION_POLICIES = ["smart-auto", "local-first", "pinned"];
var NEXT_COMPACTION_OVERRIDES = ["auto", "local", "cheap", "self"];
var CONTROL_MODES = ["manual", "auto"];
var DEFAULT_SETTINGS = Object.freeze({
  uiMode: "full",
  policy: "smart-auto",
  controlMode: "manual",
  manualThresholdTokens: 16e4,
  coherenceBias: 0.5,
  normalModelId: "",
  compactionModelId: "",
  localModelId: "",
  localContextBudgetTokens: 64e3,
  weekendBudgetUsd: 20,
  warmAmberSec: 150,
  warmRedSec: 240,
  guardEnabled: true,
  maxTurnSpendUsd: 3,
  maxSessionSpendUsd: 15
});
var ConfigValidationError = class extends Error {
  field;
  constructor(field, message) {
    super(`Invalid setting "${field}": ${message}`);
    this.name = "ConfigValidationError";
    this.field = field;
  }
};
function isOneOf(value, allowed) {
  return typeof value === "string" && allowed.includes(value);
}
function isFinitePositive(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
function resolveSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const warmAmberSec = isFinitePositive(src.warmAmberSec) ? Math.round(src.warmAmberSec) : DEFAULT_SETTINGS.warmAmberSec;
  const rawRed = isFinitePositive(src.warmRedSec) ? Math.round(src.warmRedSec) : DEFAULT_SETTINGS.warmRedSec;
  const warmRedSec = rawRed > warmAmberSec ? rawRed : Math.max(warmAmberSec + 30, DEFAULT_SETTINGS.warmRedSec);
  const coherenceBias = typeof src.coherenceBias === "number" && Number.isFinite(src.coherenceBias) ? Math.min(1, Math.max(0, src.coherenceBias)) : DEFAULT_SETTINGS.coherenceBias;
  const manualThresholdTokens = isFinitePositive(src.manualThresholdTokens) ? Math.min(9e5, Math.max(24e3, Math.round(src.manualThresholdTokens))) : DEFAULT_SETTINGS.manualThresholdTokens;
  const localContextBudgetTokens = isFinitePositive(src.localContextBudgetTokens) ? Math.min(512e3, Math.max(8e3, Math.round(src.localContextBudgetTokens))) : DEFAULT_SETTINGS.localContextBudgetTokens;
  const weekendBudgetUsd = typeof src.weekendBudgetUsd === "number" && Number.isFinite(src.weekendBudgetUsd) && src.weekendBudgetUsd >= 1 ? Math.round(src.weekendBudgetUsd * 100) / 100 : DEFAULT_SETTINGS.weekendBudgetUsd;
  const guardEnabled = typeof src.guardEnabled === "boolean" ? src.guardEnabled : DEFAULT_SETTINGS.guardEnabled;
  const maxTurnSpendUsd = typeof src.maxTurnSpendUsd === "number" && Number.isFinite(src.maxTurnSpendUsd) && src.maxTurnSpendUsd >= 0 ? Math.min(1e3, Math.round(src.maxTurnSpendUsd * 100) / 100) : DEFAULT_SETTINGS.maxTurnSpendUsd;
  const maxSessionSpendUsd = typeof src.maxSessionSpendUsd === "number" && Number.isFinite(src.maxSessionSpendUsd) && src.maxSessionSpendUsd >= 0 ? Math.min(1e4, Math.round(src.maxSessionSpendUsd * 100) / 100) : DEFAULT_SETTINGS.maxSessionSpendUsd;
  return {
    uiMode: isOneOf(src.uiMode, UI_MODES) ? src.uiMode : DEFAULT_SETTINGS.uiMode,
    policy: isOneOf(src.policy, COMPACTION_POLICIES) ? src.policy : DEFAULT_SETTINGS.policy,
    controlMode: isOneOf(src.controlMode, CONTROL_MODES) ? src.controlMode : DEFAULT_SETTINGS.controlMode,
    manualThresholdTokens,
    coherenceBias,
    normalModelId: typeof src.normalModelId === "string" ? src.normalModelId.trim() : DEFAULT_SETTINGS.normalModelId,
    compactionModelId: typeof src.compactionModelId === "string" ? src.compactionModelId.trim() : DEFAULT_SETTINGS.compactionModelId,
    localModelId: typeof src.localModelId === "string" ? src.localModelId.trim() : DEFAULT_SETTINGS.localModelId,
    localContextBudgetTokens,
    weekendBudgetUsd,
    warmAmberSec,
    warmRedSec,
    guardEnabled,
    maxTurnSpendUsd,
    maxSessionSpendUsd
  };
}
function validateSettingsPatch(current, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    throw new ConfigValidationError("body", "Settings patch must be a JSON object");
  }
  const next = { ...current };
  if ("uiMode" in patch) {
    if (!isOneOf(patch.uiMode, UI_MODES)) {
      throw new ConfigValidationError("uiMode", `must be one of ${UI_MODES.join(", ")}`);
    }
    next.uiMode = patch.uiMode;
  }
  if ("policy" in patch) {
    if (!isOneOf(patch.policy, COMPACTION_POLICIES)) {
      throw new ConfigValidationError("policy", `must be one of ${COMPACTION_POLICIES.join(", ")}`);
    }
    next.policy = patch.policy;
  }
  if ("controlMode" in patch) {
    if (!isOneOf(patch.controlMode, CONTROL_MODES)) {
      throw new ConfigValidationError("controlMode", `must be one of ${CONTROL_MODES.join(", ")}`);
    }
    next.controlMode = patch.controlMode;
  }
  if ("manualThresholdTokens" in patch) {
    if (typeof patch.manualThresholdTokens !== "number" || !Number.isFinite(patch.manualThresholdTokens) || patch.manualThresholdTokens < 24e3 || patch.manualThresholdTokens > 9e5) {
      throw new ConfigValidationError("manualThresholdTokens", "must be a finite number between 24000 and 900000");
    }
    next.manualThresholdTokens = Math.round(patch.manualThresholdTokens);
  }
  if ("coherenceBias" in patch) {
    if (typeof patch.coherenceBias !== "number" || !Number.isFinite(patch.coherenceBias) || patch.coherenceBias < 0 || patch.coherenceBias > 1) {
      throw new ConfigValidationError("coherenceBias", "must be a finite number between 0 and 1");
    }
    next.coherenceBias = patch.coherenceBias;
  }
  for (const key of ["normalModelId", "compactionModelId", "localModelId"]) {
    if (key in patch) {
      if (typeof patch[key] !== "string") {
        throw new ConfigValidationError(key, "must be a string");
      }
      next[key] = patch[key].trim();
    }
  }
  if ("localContextBudgetTokens" in patch) {
    if (typeof patch.localContextBudgetTokens !== "number" || !Number.isFinite(patch.localContextBudgetTokens) || patch.localContextBudgetTokens < 8e3 || patch.localContextBudgetTokens > 512e3) {
      throw new ConfigValidationError("localContextBudgetTokens", "must be between 8000 and 512000");
    }
    next.localContextBudgetTokens = Math.round(patch.localContextBudgetTokens);
  }
  if ("weekendBudgetUsd" in patch) {
    if (typeof patch.weekendBudgetUsd !== "number" || !Number.isFinite(patch.weekendBudgetUsd) || patch.weekendBudgetUsd < 1 || patch.weekendBudgetUsd > 1e4) {
      throw new ConfigValidationError("weekendBudgetUsd", "must be between 1 and 10000");
    }
    next.weekendBudgetUsd = Math.round(patch.weekendBudgetUsd * 100) / 100;
  }
  if ("warmAmberSec" in patch) {
    if (typeof patch.warmAmberSec !== "number" || !Number.isFinite(patch.warmAmberSec) || patch.warmAmberSec < 30 || patch.warmAmberSec > 3600) {
      throw new ConfigValidationError("warmAmberSec", "must be between 30 and 3600 seconds");
    }
    next.warmAmberSec = Math.round(patch.warmAmberSec);
  }
  if ("warmRedSec" in patch) {
    if (typeof patch.warmRedSec !== "number" || !Number.isFinite(patch.warmRedSec) || patch.warmRedSec < 60 || patch.warmRedSec > 7200) {
      throw new ConfigValidationError("warmRedSec", "must be between 60 and 7200 seconds");
    }
    next.warmRedSec = Math.round(patch.warmRedSec);
  }
  if (next.warmRedSec <= next.warmAmberSec) {
    throw new ConfigValidationError("warmRedSec", "must be strictly greater than warmAmberSec");
  }
  if ("guardEnabled" in patch) {
    if (typeof patch.guardEnabled !== "boolean") {
      throw new ConfigValidationError("guardEnabled", "must be a boolean");
    }
    next.guardEnabled = patch.guardEnabled;
  }
  if ("maxTurnSpendUsd" in patch) {
    if (typeof patch.maxTurnSpendUsd !== "number" || !Number.isFinite(patch.maxTurnSpendUsd) || patch.maxTurnSpendUsd < 0 || patch.maxTurnSpendUsd > 1e3) {
      throw new ConfigValidationError("maxTurnSpendUsd", "must be between 0 and 1000");
    }
    next.maxTurnSpendUsd = Math.round(patch.maxTurnSpendUsd * 100) / 100;
  }
  if ("maxSessionSpendUsd" in patch) {
    if (typeof patch.maxSessionSpendUsd !== "number" || !Number.isFinite(patch.maxSessionSpendUsd) || patch.maxSessionSpendUsd < 0 || patch.maxSessionSpendUsd > 1e4) {
      throw new ConfigValidationError("maxSessionSpendUsd", "must be between 0 and 10000");
    }
    next.maxSessionSpendUsd = Math.round(patch.maxSessionSpendUsd * 100) / 100;
  }
  return resolveSettings(next);
}

// src/core/catalog.ts
var CURATED_RECOMMENDATIONS = Object.freeze([
  {
    id: "openrouter:google/gemini-4-neon:floor",
    provider: "openrouter",
    model: "google/gemini-4-neon:floor",
    label: "Gemini 4 Neon (Flex :floor \xB7 50% off)",
    tier: "flex",
    contextWindow: 1048576,
    inputPerM: 1.5,
    outputPerM: 7.5,
    cacheReadPerM: 0.075,
    notes: "Google AI Studio Flex tier \u2014 50% off Standard with ~91% live cache hit rate.",
    yamlSnippet: [
      "- id: google/gemini-4-neon:floor",
      "  name: Gemini 4 Neon (Flex :floor)",
      "  contextWindow: 1048576",
      "  maxTokens: 65536",
      "  reasoning: true"
    ].join("\n")
  },
  {
    id: "openrouter:google/gemini-4-hydrogen:floor",
    provider: "openrouter",
    model: "google/gemini-4-hydrogen:floor",
    label: "Gemini 4 Hydrogen (Flex :floor \xB7 Fast Cheap)",
    tier: "flex",
    contextWindow: 1048576,
    inputPerM: 0.75,
    outputPerM: 3.75,
    cacheReadPerM: 0.0375,
    notes: "1M context cheap summarizer & fast coding fallback ($0.75/$3.75/$0.0375).",
    yamlSnippet: [
      "- id: google/gemini-4-hydrogen:floor",
      "  name: Gemini 4 Hydrogen (Flex :floor)",
      "  contextWindow: 1048576",
      "  maxTokens: 65536",
      "  reasoning: true"
    ].join("\n")
  },
  {
    id: "openrouter:qwen/qwen3.8-27b",
    provider: "openrouter",
    model: "qwen/qwen3.8-27b",
    label: "Qwen 3.8 27B (Ultra-Cheap Cold Compaction)",
    tier: "standard",
    contextWindow: 262144,
    inputPerM: 0.24,
    outputPerM: 2.2,
    cacheReadPerM: 0.05,
    notes: "Best cold-pause summarizer up to 240k tokens (~6\xA2 per cold compaction).",
    yamlSnippet: [
      "- id: qwen/qwen3.8-27b",
      "  name: Qwen 3.8 27B",
      "  contextWindow: 262144",
      "  maxTokens: 32768"
    ].join("\n")
  }
]);
var OFFLINE_FALLBACK_PRICING = Object.freeze({
  "google/gemini-4-neon:floor": {
    inputPerM: 1.5,
    outputPerM: 7.5,
    cacheReadPerM: 0.075,
    cacheWritePerM: 1.5,
    contextWindow: 1048576,
    tier: "flex"
  },
  "google/gemini-4-neon": {
    inputPerM: 3,
    outputPerM: 15,
    cacheReadPerM: 0.15,
    cacheWritePerM: 3,
    contextWindow: 1048576,
    tier: "standard"
  },
  "google/gemini-4-hydrogen:floor": {
    inputPerM: 0.75,
    outputPerM: 3.75,
    cacheReadPerM: 0.0375,
    cacheWritePerM: 0.75,
    contextWindow: 1048576,
    tier: "flex"
  },
  "google/gemini-4-hydrogen": {
    inputPerM: 1.5,
    outputPerM: 7.5,
    cacheReadPerM: 0.075,
    cacheWritePerM: 1.5,
    contextWindow: 1048576,
    tier: "standard"
  },
  "google/gemini-4-carbon": {
    inputPerM: 5,
    outputPerM: 25,
    cacheReadPerM: 0.25,
    cacheWritePerM: 5,
    contextWindow: 1048576,
    tier: "standard"
  },
  "qwen/qwen3.8-27b": {
    inputPerM: 0.24,
    outputPerM: 2.2,
    cacheReadPerM: 0.05,
    cacheWritePerM: 0.24,
    contextWindow: 262144,
    tier: "standard"
  },
  "deepseek/deepseek-chat": {
    inputPerM: 0.28,
    outputPerM: 0.42,
    cacheReadPerM: 0.028,
    cacheWritePerM: 0.28,
    contextWindow: 131072,
    tier: "standard"
  }
});
function findMissingRecommendations(callableModels) {
  const present = new Set(callableModels.map((m) => m.model.toLowerCase()));
  return CURATED_RECOMMENDATIONS.filter((rec) => !present.has(rec.model.toLowerCase()));
}
function buildCombinedYamlSnippet(recommendations) {
  if (recommendations.length === 0) return "";
  return [
    "# Paste under your openrouter provider models[] in cordis.patch.yml:",
    ...recommendations.map((r) => r.yamlSnippet)
  ].join("\n");
}

// src/core/pricing.ts
var LOCAL_PROVIDER_RE = /^(llama|local|ollama|lmstudio|vllm|exl3|tabby|strata)/i;
var LOCAL_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i;
var CONSERVATIVE_DEFAULT_PRICING = Object.freeze({
  inputPerM: 3,
  outputPerM: 15,
  cacheReadPerM: 0.15,
  cacheWritePerM: 3,
  contextWindow: 2e5,
  tier: "standard"
});
function isLocalProvider(provider, baseUrl) {
  if (LOCAL_PROVIDER_RE.test(provider.trim())) return true;
  if (typeof baseUrl === "string" && LOCAL_URL_RE.test(baseUrl.trim())) return true;
  return false;
}
function detectPricingTier(provider, model, baseUrl) {
  if (isLocalProvider(provider, baseUrl)) return "local";
  if (model.toLowerCase().includes(":floor")) return "flex";
  return "standard";
}
function parsePerTokenToPerM(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return raw * 1e6;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return n * 1e6;
  }
  return null;
}
function parseOpenRouterModelsPayload(payload, nowIso) {
  const out = {};
  if (!payload || typeof payload !== "object") return out;
  const data = payload.data;
  if (!Array.isArray(data)) return out;
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const rec = item;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id) continue;
    const pricing = rec.pricing && typeof rec.pricing === "object" ? rec.pricing : null;
    if (!pricing) continue;
    const inputPerM = parsePerTokenToPerM(pricing.prompt);
    const outputPerM = parsePerTokenToPerM(pricing.completion);
    if (inputPerM === null || outputPerM === null) continue;
    const cacheReadRaw = parsePerTokenToPerM(pricing.input_cache_read);
    const cacheWriteRaw = parsePerTokenToPerM(pricing.input_cache_write);
    const cacheReadPerM = cacheReadRaw !== null ? cacheReadRaw : round6(inputPerM * 0.1);
    const cacheWritePerM = cacheWriteRaw !== null ? cacheWriteRaw : inputPerM;
    const ctxRaw = typeof rec.context_length === "number" && Number.isFinite(rec.context_length) && rec.context_length > 0 ? Math.round(rec.context_length) : 2e5;
    out[id] = {
      id,
      inputPerM: round6(inputPerM),
      outputPerM: round6(outputPerM),
      cacheReadPerM: round6(cacheReadPerM),
      cacheWritePerM: round6(cacheWritePerM),
      contextWindow: ctxRaw,
      tier: id.toLowerCase().includes(":floor") ? "flex" : "standard",
      source: "live",
      updatedAt: nowIso
    };
  }
  return out;
}
function resolveModelPricing(provider, model, liveMap, baseUrl) {
  const cleanModel = model.trim();
  if (isLocalProvider(provider, baseUrl)) {
    return {
      id: cleanModel || provider,
      inputPerM: 0,
      outputPerM: 0,
      cacheReadPerM: 0,
      cacheWritePerM: 0,
      contextWindow: 65536,
      tier: "local",
      source: "local",
      updatedAt: null
    };
  }
  if (liveMap && cleanModel in liveMap) {
    return liveMap[cleanModel];
  }
  if (cleanModel in OFFLINE_FALLBACK_PRICING) {
    const fb = OFFLINE_FALLBACK_PRICING[cleanModel];
    return { id: cleanModel, ...fb, source: "fallback", updatedAt: null };
  }
  if (cleanModel.toLowerCase().endsWith(":floor")) {
    const baseId = cleanModel.slice(0, -":floor".length);
    const baseLive = liveMap?.[baseId];
    if (baseLive) {
      return {
        ...baseLive,
        id: cleanModel,
        inputPerM: round6(baseLive.inputPerM * 0.5),
        outputPerM: round6(baseLive.outputPerM * 0.5),
        cacheReadPerM: round6(baseLive.cacheReadPerM * 0.5),
        cacheWritePerM: round6(baseLive.cacheWritePerM * 0.5),
        tier: "flex"
      };
    }
    const baseFb = OFFLINE_FALLBACK_PRICING[baseId];
    if (baseFb) {
      return {
        id: cleanModel,
        inputPerM: round6(baseFb.inputPerM * 0.5),
        outputPerM: round6(baseFb.outputPerM * 0.5),
        cacheReadPerM: round6(baseFb.cacheReadPerM * 0.5),
        cacheWritePerM: round6(baseFb.cacheWritePerM * 0.5),
        contextWindow: baseFb.contextWindow,
        tier: "flex",
        source: "fallback",
        updatedAt: null
      };
    }
  }
  return {
    id: cleanModel || "unknown",
    ...CONSERVATIVE_DEFAULT_PRICING,
    tier: detectPricingTier(provider, cleanModel, baseUrl),
    source: "fallback",
    updatedAt: null
  };
}
function calculateUsageCost(usage, pricing) {
  const uncached = Math.max(0, usage.uncachedInputTokens);
  const cached = Math.max(0, usage.cachedInputTokens);
  const output = Math.max(0, usage.outputTokens);
  const uncachedCostUsd = round6(uncached / 1e6 * pricing.inputPerM);
  const cachedCostUsd = round6(cached / 1e6 * pricing.cacheReadPerM);
  const outputCostUsd = round6(output / 1e6 * pricing.outputPerM);
  const totalCostUsd = round6(uncachedCostUsd + cachedCostUsd + outputCostUsd);
  return {
    uncachedCostUsd,
    cachedCostUsd,
    outputCostUsd,
    totalCostUsd
  };
}
function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

// src/core/ema.ts
var DEFAULT_EMA_PRIORS = Object.freeze({
  sampleCount: 0,
  deltaTokensPerStep: 4e3,
  pauseProbability: 0.04,
  outputTokensPerStep: 1200,
  compactionOutputTokens: 3500,
  compactionDurationSec: null,
  compactionTokPerSec: null,
  ttlSec: 300,
  lastUpdatedAt: null
});
function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
function updateEmaStats(prev, obs) {
  const alpha = prev.sampleCount < 10 ? 0.25 : 0.12;
  const delta = clamp(Number.isFinite(obs.deltaTokens) ? obs.deltaTokens : prev.deltaTokensPerStep, 250, 6e4);
  const output = clamp(Number.isFinite(obs.outputTokens) ? obs.outputTokens : prev.outputTokensPerStep, 50, 16e3);
  const pauseSample = obs.wasColdPause ? 1 : 0;
  let ttlSec = prev.ttlSec;
  if (typeof obs.observedIdleSec === "number" && Number.isFinite(obs.observedIdleSec) && obs.observedIdleSec >= 60 && typeof obs.cacheHitRatio === "number" && Number.isFinite(obs.cacheHitRatio)) {
    if (obs.cacheHitRatio >= 0.7 && obs.observedIdleSec > ttlSec) {
      ttlSec = clamp(ttlSec + alpha * (obs.observedIdleSec - ttlSec), 120, 900);
    } else if (obs.cacheHitRatio <= 0.3 && obs.observedIdleSec < ttlSec) {
      ttlSec = clamp(ttlSec + alpha * (obs.observedIdleSec - ttlSec), 120, 900);
    }
  }
  return {
    sampleCount: prev.sampleCount + 1,
    deltaTokensPerStep: Math.round(prev.deltaTokensPerStep * (1 - alpha) + delta * alpha),
    pauseProbability: Math.round((prev.pauseProbability * (1 - alpha) + pauseSample * alpha) * 1e4) / 1e4,
    outputTokensPerStep: Math.round(prev.outputTokensPerStep * (1 - alpha) + output * alpha),
    compactionOutputTokens: prev.compactionOutputTokens,
    compactionDurationSec: prev.compactionDurationSec,
    compactionTokPerSec: prev.compactionTokPerSec,
    ttlSec: Math.round(ttlSec),
    lastUpdatedAt: obs.nowIso ?? (/* @__PURE__ */ new Date()).toISOString()
  };
}
function updateCompactionOutputEma(prev, compactionOutputTokens, nowIso, durationSec) {
  if (!Number.isFinite(compactionOutputTokens) || compactionOutputTokens <= 0) return prev;
  const alpha = 0.25;
  const clampedOut = clamp(compactionOutputTokens, 800, 24e3);
  let nextDuration = prev.compactionDurationSec;
  let nextTps = prev.compactionTokPerSec;
  if (typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec >= 0.1) {
    const clampedDur = clamp(durationSec, 0.5, 300);
    const sampleTps = clamp(compactionOutputTokens / clampedDur, 1, 2e3);
    nextDuration = prev.compactionDurationSec == null ? Math.round(clampedDur * 10) / 10 : Math.round((prev.compactionDurationSec * (1 - alpha) + clampedDur * alpha) * 10) / 10;
    nextTps = prev.compactionTokPerSec == null ? Math.round(sampleTps * 10) / 10 : Math.round((prev.compactionTokPerSec * (1 - alpha) + sampleTps * alpha) * 10) / 10;
  }
  return {
    ...prev,
    compactionOutputTokens: Math.round(prev.compactionOutputTokens * (1 - alpha) + clampedOut * alpha),
    compactionDurationSec: nextDuration,
    compactionTokPerSec: nextTps,
    lastUpdatedAt: nowIso ?? (/* @__PURE__ */ new Date()).toISOString()
  };
}
function resolveEmaStats(raw) {
  if (!raw || typeof raw !== "object") return DEFAULT_EMA_PRIORS;
  const sampleCount = typeof raw.sampleCount === "number" && Number.isFinite(raw.sampleCount) && raw.sampleCount >= 0 ? Math.round(raw.sampleCount) : 0;
  return {
    sampleCount,
    deltaTokensPerStep: typeof raw.deltaTokensPerStep === "number" && Number.isFinite(raw.deltaTokensPerStep) && raw.deltaTokensPerStep > 0 ? clamp(Math.round(raw.deltaTokensPerStep), 250, 6e4) : DEFAULT_EMA_PRIORS.deltaTokensPerStep,
    pauseProbability: typeof raw.pauseProbability === "number" && Number.isFinite(raw.pauseProbability) ? clamp(raw.pauseProbability, 2e-3, 0.5) : DEFAULT_EMA_PRIORS.pauseProbability,
    outputTokensPerStep: typeof raw.outputTokensPerStep === "number" && Number.isFinite(raw.outputTokensPerStep) && raw.outputTokensPerStep > 0 ? clamp(Math.round(raw.outputTokensPerStep), 50, 16e3) : DEFAULT_EMA_PRIORS.outputTokensPerStep,
    compactionOutputTokens: typeof raw.compactionOutputTokens === "number" && Number.isFinite(raw.compactionOutputTokens) && raw.compactionOutputTokens > 0 ? clamp(Math.round(raw.compactionOutputTokens), 800, 24e3) : DEFAULT_EMA_PRIORS.compactionOutputTokens,
    compactionDurationSec: typeof raw.compactionDurationSec === "number" && Number.isFinite(raw.compactionDurationSec) && raw.compactionDurationSec > 0 ? Math.round(clamp(raw.compactionDurationSec, 0.5, 300) * 10) / 10 : null,
    compactionTokPerSec: typeof raw.compactionTokPerSec === "number" && Number.isFinite(raw.compactionTokPerSec) && raw.compactionTokPerSec > 0 ? Math.round(clamp(raw.compactionTokPerSec, 1, 2e3) * 10) / 10 : null,
    ttlSec: typeof raw.ttlSec === "number" && Number.isFinite(raw.ttlSec) && raw.ttlSec > 0 ? clamp(Math.round(raw.ttlSec), 120, 900) : DEFAULT_EMA_PRIORS.ttlSec,
    lastUpdatedAt: typeof raw.lastUpdatedAt === "string" ? raw.lastUpdatedAt : null
  };
}

// src/core/optimum.ts
var DEFAULT_COMPACTION_OUTPUT_TOKENS = 3500;
function clamp2(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
function round4(n) {
  return Math.round(n * 1e4) / 1e4;
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
function estimateCompactionCallCost(contextTokens, normalPricing, compactionPricing, isWarmSelfSummarize = true, compactionOutputTokens) {
  const target = isWarmSelfSummarize ? normalPricing : compactionPricing ?? normalPricing;
  if (target.tier === "local") return 0;
  const inputRatePerM = isWarmSelfSummarize ? target.cacheReadPerM : target.inputPerM;
  const inputUsd = Math.max(0, contextTokens) / 1e6 * inputRatePerM;
  const estOutputTokens = typeof compactionOutputTokens === "number" && Number.isFinite(compactionOutputTokens) && compactionOutputTokens > 0 ? compactionOutputTokens : Math.max(DEFAULT_COMPACTION_OUTPUT_TOKENS, Math.round(Math.max(0, contextTokens) * 0.02));
  const outputUsd = estOutputTokens / 1e6 * target.outputPerM;
  return round4(inputUsd + outputUsd);
}
function computeOptimum(input) {
  const { normalPricing, compactionPricing, ema, settings } = input;
  const ctxWindow = Math.max(32e3, normalPricing.contextWindow || 2e5);
  const retainedFloorTokens = clamp2(
    Math.round(input.retainedFloorTokens ?? 24e3),
    8e3,
    Math.round(ctxWindow * 0.25)
  );
  const maxThreshold = Math.min(Math.round(ctxWindow * 0.85), 75e4);
  const minThreshold = Math.min(maxThreshold, Math.max(48e3, retainedFloorTokens * 2));
  if (normalPricing.tier === "local") {
    const bias2 = clamp2(settings.coherenceBias, 0, 1);
    const optimumTokens2 = Math.round(
      clamp2(minThreshold + (maxThreshold - minThreshold) * (0.5 + bias2 * 0.4), minThreshold, maxThreshold)
    );
    const activeThresholdTokens2 = settings.controlMode === "auto" ? optimumTokens2 : clamp2(Math.round(settings.manualThresholdTokens), minThreshold, maxThreshold);
    const compactionsPer100Steps2 = round2(100 * ema.deltaTokensPerStep / Math.max(1, activeThresholdTokens2 - retainedFloorTokens));
    return {
      rawEoqTokens: optimumTokens2,
      optimumTokens: optimumTokens2,
      activeThresholdTokens: activeThresholdTokens2,
      retainedFloorTokens,
      compactionCostUsd: 0,
      costPer100StepsUsd: 0,
      costPerColdPauseUsd: 0,
      compactionsPer100Steps: compactionsPer100Steps2,
      confidenceLabel: ema.sampleCount > 0 ? `Live Calibrated (${ema.sampleCount} steps)` : "Default Prior",
      rationale: `Local $0 KV-cache \u2014 optimum sits at ${Math.round(optimumTokens2 / 1e3)}k tokens for coherence.`
    };
  }
  const pIn = normalPricing.inputPerM / 1e6;
  const pCacheRead = normalPricing.cacheReadPerM / 1e6;
  const pPause = clamp2(ema.pauseProbability, 2e-3, 0.5);
  const delta = Math.max(250, ema.deltaTokensPerStep);
  const nominalCtx = clamp2(16e4, minThreshold, maxThreshold);
  const warmCost = estimateCompactionCallCost(
    nominalCtx,
    normalPricing,
    compactionPricing,
    true,
    ema.compactionOutputTokens
  );
  const coldCost = estimateCompactionCallCost(
    nominalCtx,
    normalPricing,
    compactionPricing,
    false,
    ema.compactionOutputTokens
  );
  const blendedCompactCost = Math.max(0.03, warmCost * (1 - pPause) + coldCost * pPause);
  const denom = 0.5 * (pCacheRead + pPause * pIn);
  const rawDelta = denom > 0 ? Math.sqrt(delta * blendedCompactCost / denom) : 14e4;
  const rawEoqTokens = Math.round(retainedFloorTokens + rawDelta);
  const bias = clamp2(settings.coherenceBias, 0, 1);
  const biasMultiplier = bias <= 0.5 ? 0.65 + bias / 0.5 * 0.35 : 1 + (bias - 0.5) / 0.5 * 0.55;
  const biasedTokens = Math.round(retainedFloorTokens + rawDelta * biasMultiplier);
  const optimumTokens = Math.round(clamp2(biasedTokens, minThreshold, maxThreshold) / 1e3) * 1e3;
  const activeThresholdTokens = settings.controlMode === "auto" ? optimumTokens : clamp2(Math.round(settings.manualThresholdTokens), minThreshold, maxThreshold);
  const avgCtx = (retainedFloorTokens + activeThresholdTokens) / 2;
  const compactionsPer100Steps = round2(100 * delta / Math.max(1, activeThresholdTokens - retainedFloorTokens));
  const costPerColdPauseUsd = round4(avgCtx / 1e6 * normalPricing.inputPerM);
  const stepInputUsd = avgCtx / 1e6 * (normalPricing.cacheReadPerM + pPause * normalPricing.inputPerM);
  const stepOutputUsd = ema.outputTokensPerStep / 1e6 * normalPricing.outputPerM;
  const costPer100StepsUsd = round4(100 * (stepInputUsd + stepOutputUsd) + compactionsPer100Steps * blendedCompactCost);
  const confidenceLabel = ema.sampleCount > 0 ? `Live Calibrated (${ema.sampleCount} steps)` : "Default Prior";
  const biasName = bias < 0.33 ? "Economy" : bias > 0.67 ? "Deep Coherence" : "Balanced";
  const rationale = `${biasName} bias on ${normalPricing.id} ($${normalPricing.inputPerM}/M in, $${normalPricing.cacheReadPerM}/M cache): EOQ targets ${Math.round(optimumTokens / 1e3)}k (~${compactionsPer100Steps} compactions / 100 steps, $${costPerColdPauseUsd.toFixed(2)} avg cold pause).`;
  return {
    rawEoqTokens,
    optimumTokens,
    activeThresholdTokens,
    retainedFloorTokens,
    compactionCostUsd: round4(blendedCompactCost),
    costPer100StepsUsd,
    costPerColdPauseUsd,
    compactionsPer100Steps,
    confidenceLabel,
    rationale
  };
}

// src/core/cache-state.ts
function round42(n) {
  return Math.round(n * 1e4) / 1e4;
}
function computeWarmthSnapshot(input) {
  const { nowMs, lastRequestAt, lastContextTokens, modelSwitched, pricing, settings } = input;
  const ctx = Math.max(0, lastContextTokens);
  if (pricing.tier === "local") {
    return {
      state: "blue",
      idleSec: lastRequestAt != null ? Math.max(0, Math.floor((nowMs - lastRequestAt) / 1e3)) : 0,
      coldSendUsd: 0,
      warmCompactUsd: 0,
      tier: "local",
      actionHint: "local",
      canCompactWarm: false
    };
  }
  const coldSendUsd = round42(ctx / 1e6 * pricing.inputPerM);
  const warmCompactUsd = estimateCompactionCallCost(ctx, pricing, null, true);
  if (modelSwitched && ctx > 0) {
    return {
      state: "red",
      idleSec: lastRequestAt != null ? Math.max(0, Math.floor((nowMs - lastRequestAt) / 1e3)) : 0,
      coldSendUsd,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: ctx >= 1e5 ? "compact-cheap" : "continue",
      canCompactWarm: false
    };
  }
  if (lastRequestAt == null) {
    return {
      state: "green",
      idleSec: 0,
      coldSendUsd: 0,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: "hot",
      canCompactWarm: false
    };
  }
  const idleSec = Math.max(0, Math.floor((nowMs - lastRequestAt) / 1e3));
  if (idleSec < settings.warmAmberSec) {
    return {
      state: "green",
      idleSec,
      coldSendUsd: 0,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: "hot",
      canCompactWarm: false
    };
  }
  if (idleSec < settings.warmRedSec) {
    return {
      state: "amber",
      idleSec,
      coldSendUsd,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: "compact-warm",
      canCompactWarm: ctx > 0
    };
  }
  return {
    state: "red",
    idleSec,
    coldSendUsd,
    warmCompactUsd,
    tier: pricing.tier,
    actionHint: ctx >= 1e5 ? "compact-cheap" : "continue",
    canCompactWarm: false
  };
}

// src/core/routing.ts
function findCallableById(callableModels, id) {
  const clean = id.trim().toLowerCase();
  if (!clean) return void 0;
  return callableModels.find(
    (m) => m.id.toLowerCase() === clean || m.model.toLowerCase() === clean
  );
}
function fitsContextWindow(model, tokens) {
  if (tokens <= 0) return true;
  return tokens <= Math.floor(model.contextWindow * 0.88);
}
function estimateOptionsTokens(options) {
  const msgs = options.messages;
  if (!Array.isArray(msgs) || msgs.length === 0) return 0;
  let chars = 0;
  for (const m of msgs) {
    if (!m || typeof m !== "object") continue;
    const content = m.content;
    if (typeof content === "string") {
      chars += content.length;
    } else if (Array.isArray(content)) {
      for (const part of content) {
        if (part && typeof part === "object" && typeof part.text === "string") {
          chars += part.text.length;
        }
      }
    }
  }
  return Math.ceil(chars / 4);
}
var LOWEST_EFFORT_PREFERENCE = ["off", "none", "minimal", "low"];
function pickLowestReasoningEffort(supportedEfforts) {
  if (supportedEfforts.length === 0) return null;
  for (const preferred of LOWEST_EFFORT_PREFERENCE) {
    const match = supportedEfforts.find((e) => e.toLowerCase() === preferred);
    if (match) return match;
  }
  return supportedEfforts[0] ?? null;
}
function resolveTargetReasoningEffort(target, sameModel) {
  if (target && Array.isArray(target.reasoningEfforts)) {
    return pickLowestReasoningEffort(target.reasoningEfforts);
  }
  return sameModel ? void 0 : null;
}
function decideCompactionRoute(input) {
  const { options, warmthState, estimatedContextTokens, settings, callableModels } = input;
  const origProvider = typeof options.provider === "string" ? options.provider : "";
  const origModel = typeof options.model === "string" ? options.model : "";
  if (options.purpose !== "compaction") {
    return {
      intercepted: false,
      targetProvider: origProvider,
      targetModel: origModel,
      pinThinkingOff: false,
      reason: "passthrough"
    };
  }
  const ctxTokens = estimatedContextTokens > 0 ? estimatedContextTokens : estimateOptionsTokens(options);
  const cheapTarget = findCallableById(callableModels, settings.compactionModelId);
  const localTarget = findCallableById(callableModels, settings.localModelId);
  const origCallable = callableModels.find(
    (m) => m.provider === origProvider && m.model === origModel
  );
  const origFits = origCallable ? fitsContextWindow(origCallable, ctxTokens) : true;
  const makeDecision = (targetProvider, targetModel, targetCallable, reason) => {
    const sameModel = targetProvider === origProvider && targetModel === origModel;
    return {
      intercepted: true,
      targetProvider,
      targetModel,
      pinThinkingOff: true,
      targetReasoningEffort: resolveTargetReasoningEffort(targetCallable, sameModel),
      reason
    };
  };
  const override = input.nextCompactionOverride ?? "auto";
  if (override === "local" && localTarget && fitsContextWindow(localTarget, ctxTokens)) {
    return makeDecision(localTarget.provider, localTarget.model, localTarget, "override-local");
  }
  if (override === "cheap" && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, "override-cheap");
  }
  if (override === "self") {
    return makeDecision(origProvider, origModel, origCallable, "override-self");
  }
  if (settings.policy === "local-first") {
    if (localTarget && ctxTokens <= settings.localContextBudgetTokens && fitsContextWindow(localTarget, ctxTokens)) {
      return makeDecision(localTarget.provider, localTarget.model, localTarget, "local-first");
    }
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, "local-spillover");
    }
    return makeDecision(origProvider, origModel, origCallable, "warm-self");
  }
  if (settings.policy === "pinned") {
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, "pinned");
    }
    return makeDecision(origProvider, origModel, origCallable, "pinned-overflow-fallback");
  }
  const isWarm = warmthState === "green" || warmthState === "amber" || warmthState === "blue";
  if (!origFits && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, "overflow-cheap");
  }
  if (!isWarm && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, "cold-cheap");
  }
  return makeDecision(origProvider, origModel, origCallable, "warm-self");
}
function buildRewrittenCompactionOptions(options, decision) {
  const clone = { ...options };
  if (decision.targetProvider) clone.provider = decision.targetProvider;
  if (decision.targetModel) clone.model = decision.targetModel;
  if (decision.pinThinkingOff) {
    if (typeof decision.targetReasoningEffort === "string" && decision.targetReasoningEffort.length > 0) {
      clone.reasoningEffort = decision.targetReasoningEffort;
    } else if (decision.targetReasoningEffort === null) {
      delete clone.reasoningEffort;
    }
    if ("thinking" in clone) {
      delete clone.thinking;
    }
  }
  return Object.freeze(clone);
}
function reasoningEffortMatches(options, decision) {
  if (!decision.pinThinkingOff) return true;
  if ("thinking" in options) return false;
  if (decision.targetReasoningEffort === null) {
    return options.reasoningEffort === void 0;
  }
  if (typeof decision.targetReasoningEffort === "string") {
    return options.reasoningEffort === decision.targetReasoningEffort;
  }
  return true;
}
function createCompactionRouterHandler(init) {
  const seen = /* @__PURE__ */ new WeakSet();
  return function handleLlmStream(options, next) {
    if (!options || typeof options !== "object" || seen.has(options)) {
      return next();
    }
    if (options.purpose !== "compaction") {
      return next();
    }
    let decision;
    try {
      decision = init.resolveRoute(options);
    } catch (err) {
      init.onWarn?.(`compaction router failed (fail-open): ${err instanceof Error ? err.message : String(err)}`);
      return next();
    }
    if (!decision.intercepted) {
      return next();
    }
    const sameTarget = decision.targetProvider === options.provider && decision.targetModel === options.model && reasoningEffortMatches(options, decision);
    init.onDecision?.(decision);
    if (sameTarget) {
      return next();
    }
    const runtime = (this && typeof this.stream === "function" ? this : void 0) ?? init.getRuntime();
    if (!runtime || typeof runtime.stream !== "function") {
      init.onWarn?.("compaction router: no llm runtime available for re-dispatch; passing through");
      return next();
    }
    const rewritten = buildRewrittenCompactionOptions(options, decision);
    seen.add(rewritten);
    return runtime.stream(rewritten);
  };
}

// src/core/guard.ts
var DEFAULT_GUARD_OVERRIDE_USD = 5;
var PAID_OFFLOAD_CONTEXT_MIN_TOKENS = 8e4;
var CACHE_COLLAPSE_CONTEXT_MIN_TOKENS = 1e5;
var CACHE_COLLAPSE_WARM_BASELINE_RATIO = 0.7;
var CACHE_COLLAPSE_DROP_RATIO = 0.25;
var CACHE_COLLAPSE_CONSECUTIVE_STEPS = 2;
var DUPLICATE_READ_IMAGE_TRIP_COUNT = 2;
var BULK_READ_IMAGE_TRIP_COUNT = 8;
var RunawayGuardError = class extends Error {
  code = "ABORTED";
  retryable = false;
  trip;
  constructor(trip) {
    super(
      `[dsh-cache-pilot guard: ${trip.kind}] ${trip.message} Run /compact or use "Resume (+$${DEFAULT_GUARD_OVERRIDE_USD})" in Cache Pilot to continue this turn.`
    );
    this.name = "AbortError";
    this.trip = trip;
  }
};
function createInitialGuardState() {
  return {
    turnSpendUsd: 0,
    sessionSpendUsd: 0,
    overrideGrantUsd: 0,
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    hadWarmBaseline: false,
    consecutiveCollapseSteps: 0,
    lastCacheHitRatio: null,
    tripped: null
  };
}
function round43(n) {
  return Math.round(n * 1e4) / 1e4;
}
function makeTrip(state, kind, message, nowMs) {
  return {
    kind,
    message,
    trippedAt: nowMs,
    turnSpendUsd: round43(state.turnSpendUsd),
    sessionSpendUsd: round43(state.sessionSpendUsd),
    offloadCount: state.offloadCount,
    readImageCount: state.totalReadImageCalls,
    lastCacheHitRatio: state.lastCacheHitRatio
  };
}
function onGuardUserMessage(state) {
  const preserveSessionTrip = state.tripped?.kind === "session_spend";
  return {
    ...state,
    turnSpendUsd: 0,
    overrideGrantUsd: preserveSessionTrip ? state.overrideGrantUsd : 0,
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    consecutiveCollapseSteps: 0,
    tripped: preserveSessionTrip ? state.tripped : null
  };
}
function onGuardImageOffload(state, obs) {
  const nowMs = obs.nowMs ?? Date.now();
  const nextOffloadCount = state.offloadCount + 1;
  const next = {
    ...state,
    offloadCount: nextOffloadCount
  };
  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next;
  }
  if (!obs.isLocal && obs.contextTokens >= PAID_OFFLOAD_CONTEXT_MIN_TOKENS && nextOffloadCount >= 1) {
    const ctxK = Math.round(obs.contextTokens / 1e3);
    return {
      ...next,
      tripped: makeTrip(
        next,
        "image_offload",
        `image/offload mutated prefix on a ~${ctxK}k-token paid session (KV cache invalidated).`,
        nowMs
      )
    };
  }
  if (nextOffloadCount >= 2) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        "image_offload",
        `${nextOffloadCount} image/offload events in a single turn (prefix-shred / vision re-prefill loop).`,
        nowMs
      )
    };
  }
  return next;
}
function onGuardToolCall(state, obs) {
  if (obs.toolName !== "read_image") return state;
  const nowMs = obs.nowMs ?? Date.now();
  const totalReadImageCalls = state.totalReadImageCalls + 1;
  const cleanPath = typeof obs.filePath === "string" ? obs.filePath.trim() : "";
  const nextCounts = { ...state.readImageCounts };
  let pathCount = 0;
  if (cleanPath) {
    pathCount = (nextCounts[cleanPath] ?? 0) + 1;
    nextCounts[cleanPath] = pathCount;
  }
  const next = {
    ...state,
    totalReadImageCalls,
    readImageCounts: nextCounts
  };
  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next;
  }
  if (cleanPath && pathCount >= DUPLICATE_READ_IMAGE_TRIP_COUNT) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        "duplicate_read_image",
        `read_image called ${pathCount}x on "${cleanPath}" in one turn (vision re-read loop).`,
        nowMs
      )
    };
  }
  if (!obs.isLocal && obs.contextTokens >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS && totalReadImageCalls > BULK_READ_IMAGE_TRIP_COUNT) {
    const ctxK = Math.round(obs.contextTokens / 1e3);
    return {
      ...next,
      tripped: makeTrip(
        next,
        "duplicate_read_image",
        `${totalReadImageCalls} read_image calls in one turn on a ~${ctxK}k-token paid context.`,
        nowMs
      )
    };
  }
  return next;
}
function onGuardUsageStep(state, obs) {
  const nowMs = obs.nowMs ?? Date.now();
  const stepUsd = Number.isFinite(obs.stepCostUsd) && obs.stepCostUsd > 0 ? obs.stepCostUsd : 0;
  const turnSpendUsd = round43(state.turnSpendUsd + stepUsd);
  const sessionSpendUsd = round43(
    Number.isFinite(obs.sessionTotalCostUsd) && obs.sessionTotalCostUsd >= 0 ? obs.sessionTotalCostUsd : state.sessionSpendUsd + stepUsd
  );
  const totalCtx = Math.max(0, obs.uncachedInputTokens) + Math.max(0, obs.cachedInputTokens);
  const hitRatio = totalCtx > 0 ? Math.max(0, obs.cachedInputTokens) / totalCtx : null;
  const legitimateColdTransition = obs.isCompaction || obs.wasColdPause || obs.modelSwitched;
  let consecutiveCollapseSteps = state.consecutiveCollapseSteps;
  if (!legitimateColdTransition && state.hadWarmBaseline && totalCtx >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS && obs.uncachedInputTokens >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS && hitRatio !== null && hitRatio < CACHE_COLLAPSE_DROP_RATIO) {
    consecutiveCollapseSteps += 1;
  } else {
    consecutiveCollapseSteps = 0;
  }
  let hadWarmBaseline = state.hadWarmBaseline;
  if (legitimateColdTransition) {
    hadWarmBaseline = false;
  } else if (totalCtx >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS && hitRatio !== null && hitRatio >= CACHE_COLLAPSE_WARM_BASELINE_RATIO) {
    hadWarmBaseline = true;
  }
  const next = {
    ...state,
    turnSpendUsd,
    sessionSpendUsd,
    hadWarmBaseline,
    consecutiveCollapseSteps,
    lastCacheHitRatio: hitRatio !== null ? round43(hitRatio) : state.lastCacheHitRatio
  };
  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next;
  }
  const effectiveTurnBudget = obs.settings.maxTurnSpendUsd > 0 ? obs.settings.maxTurnSpendUsd + state.overrideGrantUsd : 0;
  if (effectiveTurnBudget > 0 && turnSpendUsd >= effectiveTurnBudget) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        "turn_spend",
        `Turn spend $${turnSpendUsd.toFixed(2)} reached cap $${effectiveTurnBudget.toFixed(2)}.`,
        nowMs
      )
    };
  }
  const effectiveSessionBudget = obs.settings.maxSessionSpendUsd > 0 ? obs.settings.maxSessionSpendUsd + state.overrideGrantUsd : 0;
  if (effectiveSessionBudget > 0 && sessionSpendUsd >= effectiveSessionBudget) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        "session_spend",
        `Session spend $${sessionSpendUsd.toFixed(2)} reached cap $${effectiveSessionBudget.toFixed(2)}.`,
        nowMs
      )
    };
  }
  if (consecutiveCollapseSteps >= CACHE_COLLAPSE_CONSECUTIVE_STEPS) {
    const pct = hitRatio !== null ? Math.round(hitRatio * 100) : 0;
    const ctxK = Math.round(totalCtx / 1e3);
    return {
      ...next,
      tripped: makeTrip(
        next,
        "cache_collapse",
        `KV-cache hit collapsed to ${pct}% for ${consecutiveCollapseSteps} consecutive steps on ~${ctxK}k tokens (mid-prefix mutation suspected).`,
        nowMs
      )
    };
  }
  return next;
}
function applyGuardOverride(state, extraUsd = DEFAULT_GUARD_OVERRIDE_USD) {
  const grant = Number.isFinite(extraUsd) && extraUsd > 0 ? round43(extraUsd) : DEFAULT_GUARD_OVERRIDE_USD;
  return {
    ...state,
    overrideGrantUsd: round43(state.overrideGrantUsd + grant),
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    consecutiveCollapseSteps: 0,
    tripped: null
  };
}
function toGuardSnapshot(state, settings) {
  const turnBudgetUsd = settings.maxTurnSpendUsd > 0 ? round43(settings.maxTurnSpendUsd + state.overrideGrantUsd) : 0;
  const sessionBudgetUsd = settings.maxSessionSpendUsd > 0 ? round43(settings.maxSessionSpendUsd + state.overrideGrantUsd) : 0;
  return {
    enabled: settings.guardEnabled,
    tripped: state.tripped,
    turnSpendUsd: round43(state.turnSpendUsd),
    turnBudgetUsd,
    sessionBudgetUsd,
    offloadCount: state.offloadCount,
    readImageCount: state.totalReadImageCalls,
    consecutiveCollapseSteps: state.consecutiveCollapseSteps,
    overrideGrantUsd: round43(state.overrideGrantUsd)
  };
}
export {
  BULK_READ_IMAGE_TRIP_COUNT,
  CACHE_COLLAPSE_CONSECUTIVE_STEPS,
  CACHE_COLLAPSE_CONTEXT_MIN_TOKENS,
  CACHE_COLLAPSE_DROP_RATIO,
  CACHE_COLLAPSE_WARM_BASELINE_RATIO,
  COMPACTION_POLICIES,
  CONSERVATIVE_DEFAULT_PRICING,
  CONTROL_MODES,
  CURATED_RECOMMENDATIONS,
  ConfigValidationError,
  DEFAULT_EMA_PRIORS,
  DEFAULT_GUARD_OVERRIDE_USD,
  DEFAULT_SETTINGS,
  DUPLICATE_READ_IMAGE_TRIP_COUNT,
  NEXT_COMPACTION_OVERRIDES,
  OFFLINE_FALLBACK_PRICING,
  PAID_OFFLOAD_CONTEXT_MIN_TOKENS,
  PLUGIN_NAME,
  PLUGIN_VERSION,
  RunawayGuardError,
  UI_MODES,
  applyGuardOverride,
  buildCombinedYamlSnippet,
  buildRewrittenCompactionOptions,
  calculateUsageCost,
  computeOptimum,
  computeWarmthSnapshot,
  createCompactionRouterHandler,
  createInitialGuardState,
  decideCompactionRoute,
  detectPricingTier,
  estimateCompactionCallCost,
  estimateOptionsTokens,
  findMissingRecommendations,
  isLocalProvider,
  onGuardImageOffload,
  onGuardToolCall,
  onGuardUsageStep,
  onGuardUserMessage,
  parseOpenRouterModelsPayload,
  pickLowestReasoningEffort,
  resolveEmaStats,
  resolveModelPricing,
  resolveSettings,
  toGuardSnapshot,
  updateCompactionOutputEma,
  updateEmaStats,
  validateSettingsPatch
};
//# sourceMappingURL=core.mjs.map
