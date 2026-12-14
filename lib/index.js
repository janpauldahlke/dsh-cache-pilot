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

// src/host/host-kit.ts
var DEFAULT_MAX_JSON_BODY_BYTES = 128 * 1024;
var JsonBodyError = class extends Error {
  statusCode;
  code;
  constructor(statusCode, code, message) {
    super(message);
    this.name = "JsonBodyError";
    this.statusCode = statusCode;
    this.code = code;
  }
};
function safeGet(ctx, key) {
  if (!ctx || typeof ctx !== "object") return void 0;
  const c = ctx;
  if (typeof c.get === "function") {
    try {
      const val = c.get(key);
      if (val !== void 0 && val !== null) return val;
    } catch {
    }
  }
  try {
    const val = c[key];
    return val !== void 0 && val !== null ? val : void 0;
  } catch {
    return void 0;
  }
}
function withOptionalService(ctx, serviceName, fn) {
  const c = ctx;
  if (typeof c.inject === "function") {
    c.inject([serviceName], (innerCtx) => {
      const svc2 = safeGet(innerCtx, serviceName);
      if (svc2) fn(innerCtx, svc2);
    });
    return;
  }
  const svc = safeGet(ctx, serviceName);
  if (svc) fn(ctx, svc);
}
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body)
  });
  res.end(body);
}
async function readJsonBody(req, opts) {
  const maxBytes = opts?.maxBytes ?? DEFAULT_MAX_JSON_BODY_BYTES;
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new JsonBodyError(413, "PAYLOAD_TOO_LARGE", `Request body exceeds ${maxBytes} bytes`);
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    if (opts?.allowEmpty) return {};
    throw new JsonBodyError(400, "EMPTY_BODY", "Request body is empty");
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new JsonBodyError(400, "INVALID_JSON", "Request body is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new JsonBodyError(400, "NOT_AN_OBJECT", "Request body must be a JSON object");
  }
  return parsed;
}
function createObserverErrorTracker(ctx, scope, opts) {
  const maxBurstLogs = opts?.maxBurstLogs ?? 5;
  const throttleMs = opts?.throttleMs ?? 3e4;
  let count = 0;
  let last = null;
  let windowStart = 0;
  let windowLogs = 0;
  return {
    record(site, err) {
      count += 1;
      const message = err instanceof Error ? err.message : String(err);
      last = { at: (/* @__PURE__ */ new Date()).toISOString(), site, message };
      const now = Date.now();
      if (now - windowStart >= throttleMs) {
        windowStart = now;
        windowLogs = 0;
      }
      if (windowLogs < maxBurstLogs) {
        windowLogs += 1;
        try {
          const c = ctx;
          c?.logger?.(scope)?.warn?.("[%s] observer error at %s: %s", scope, site, message);
        } catch {
        }
      }
    },
    snapshot() {
      return { observerErrors: count, lastObserverError: last };
    },
    reset() {
      count = 0;
      last = null;
      windowStart = 0;
      windowLogs = 0;
    }
  };
}

// src/host/sync.ts
var OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";
var PRICING_CACHE_TTL_MS = 6 * 3600 * 1e3;
async function syncOpenRouterPricing(opts) {
  const nowMs = opts.nowMs ?? Date.now();
  const cache = opts.store.getPricingCache();
  const existingCount = Object.keys(cache.models).length;
  if (!opts.force && cache.updatedAt && existingCount > 0) {
    const ageMs = nowMs - Date.parse(cache.updatedAt);
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < PRICING_CACHE_TTL_MS) {
      return {
        ok: true,
        refreshed: false,
        pricingSource: "live",
        pricingUpdatedAt: cache.updatedAt,
        modelCount: existingCount
      };
    }
  }
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? "live" : "fallback",
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount
    };
  }
  try {
    const res = await fetchFn(OPENROUTER_MODELS_URL, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5e3)
    });
    if (!res.ok) {
      throw new Error(`OpenRouter /models HTTP ${res.status}`);
    }
    const payload = await res.json();
    const nowIso = new Date(nowMs).toISOString();
    const models = parseOpenRouterModelsPayload(payload, nowIso);
    const count = Object.keys(models).length;
    if (count > 0) {
      opts.store.savePricingCache({ updatedAt: nowIso, models });
      return {
        ok: true,
        refreshed: true,
        pricingSource: "live",
        pricingUpdatedAt: nowIso,
        modelCount: count
      };
    }
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? "live" : "fallback",
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount
    };
  } catch (err) {
    opts.tracker?.record("sync.openrouter_models", err);
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? "live" : "fallback",
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount
    };
  }
}

// src/host/routes.ts
function parseQueryParam(req, key) {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const val = url.searchParams.get(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}
function registerCachePilotRoutes(ctx, webServer, deps) {
  const healthHandler = (_req, res) => {
    const errSnap = deps.tracker.snapshot();
    const cache = deps.store.getPricingCache();
    const hasLive = Object.keys(cache.models).length > 0;
    const uiMode = deps.store.getSettings().uiMode;
    const dto = {
      ok: true,
      plugin: PLUGIN_NAME,
      version: PLUGIN_VERSION,
      uiMode,
      enabled: uiMode !== "off",
      pricingSource: hasLive ? "live" : "fallback",
      pricingUpdatedAt: cache.updatedAt,
      activeSessions: deps.store.getSessionCount(),
      observerErrors: errSnap.observerErrors,
      lastObserverError: errSnap.lastObserverError
    };
    sendJson(res, 200, dto);
  };
  const stateHandler = async (req, res) => {
    try {
      const sessionId = parseQueryParam(req, "sessionId");
      const dto = await deps.buildState(sessionId);
      sendJson(res, 200, dto);
    } catch (err) {
      deps.tracker.record("route.GET /state", err);
      sendJson(res, 500, { ok: false, error: "Failed to build Cache Pilot state" });
    }
  };
  const settingsHandler = async (req, res) => {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed; use POST" });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const next = validateSettingsPatch(deps.store.getSettings(), body);
      deps.store.saveSettings(next);
      const sessionId = parseQueryParam(req, "sessionId");
      const dto = await deps.buildState(sessionId);
      sendJson(res, 200, dto);
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message });
        return;
      }
      if (err instanceof ConfigValidationError) {
        sendJson(res, 400, { ok: false, field: err.field, error: err.message });
        return;
      }
      deps.tracker.record("route.POST /settings", err);
      sendJson(res, 500, { ok: false, error: "Failed to update settings" });
    }
  };
  const syncHandler = async (req, res) => {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed; use POST" });
      return;
    }
    try {
      const body = await readJsonBody(req, { allowEmpty: true });
      const force = body.force !== false;
      const result = deps.onSync ? await deps.onSync(force) : await syncOpenRouterPricing({ store: deps.store, force, tracker: deps.tracker });
      sendJson(res, 200, result);
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message });
        return;
      }
      deps.tracker.record("route.POST /sync", err);
      sendJson(res, 500, { ok: false, error: "Failed to sync pricing" });
    }
  };
  const guardOverrideHandler = async (req, res) => {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed; use POST" });
      return;
    }
    try {
      const body = await readJsonBody(req, { allowEmpty: true });
      const querySessionId = parseQueryParam(req, "sessionId");
      const bodySessionId = typeof body.sessionId === "string" && body.sessionId.trim() ? body.sessionId.trim() : null;
      const sessionId = bodySessionId ?? querySessionId;
      const extraUsd = typeof body.extraUsd === "number" && Number.isFinite(body.extraUsd) && body.extraUsd > 0 ? body.extraUsd : void 0;
      deps.onGuardOverride?.(sessionId, extraUsd);
      const dto = await deps.buildState(sessionId);
      sendJson(res, 200, dto);
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message });
        return;
      }
      deps.tracker.record("route.POST /guard/override", err);
      sendJson(res, 500, { ok: false, error: "Failed to override runaway guard" });
    }
  };
  const compactionOverrideHandler = async (req, res) => {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed; use POST" });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const mode = body.mode;
      if (typeof mode !== "string" || !NEXT_COMPACTION_OVERRIDES.includes(mode)) {
        sendJson(res, 400, {
          ok: false,
          field: "mode",
          error: `mode must be one of ${NEXT_COMPACTION_OVERRIDES.join(", ")}`
        });
        return;
      }
      deps.onCompactionOverride?.(mode);
      const sessionId = parseQueryParam(req, "sessionId");
      const dto = await deps.buildState(sessionId);
      sendJson(res, 200, dto);
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message });
        return;
      }
      deps.tracker.record("route.POST /compaction-override", err);
      sendJson(res, 500, { ok: false, error: "Failed to set next compaction override" });
    }
  };
  const routes = [
    { path: "/api/cache-pilot/health", handler: healthHandler },
    { path: "/api/cache-pilot/state", handler: stateHandler },
    { path: "/api/cache-pilot/settings", handler: settingsHandler },
    { path: "/api/cache-pilot/sync", handler: syncHandler },
    { path: "/api/cache-pilot/guard/override", handler: guardOverrideHandler },
    { path: "/api/cache-pilot/compaction-override", handler: compactionOverrideHandler }
  ];
  for (const r of routes) {
    const unregister = webServer.register({
      kind: "exact",
      path: r.path,
      handler: r.handler
    });
    ctx.effect(() => unregister, `${PLUGIN_NAME}: ${r.path}`);
  }
}

// src/host/store.ts
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
var WEEKEND_WINDOW_MS = 72 * 3600 * 1e3;
var RETENTION_WINDOW_MS = 14 * 24 * 3600 * 1e3;
function safeReadJson(filePath, tracker) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    tracker?.record(`store.read(${filePath})`, err);
    return null;
  }
}
function atomicWriteJson(filePath, data, tracker) {
  try {
    const dir = join(filePath, "..");
    mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
    renameSync(tmp, filePath);
  } catch (err) {
    tracker?.record(`store.write(${filePath})`, err);
  }
}
function resolveVaultDir(baseDir) {
  if (typeof baseDir === "string" && baseDir.trim() && baseDir.trim() !== "/") {
    return join(baseDir.trim(), ".dsh", "storages", PLUGIN_NAME);
  }
  const envDir = process.env.DSH_CACHE_PILOT_DIR;
  if (typeof envDir === "string" && envDir.trim()) {
    return envDir.trim();
  }
  const dshHome = process.env.DSH_HOME;
  if (typeof dshHome === "string" && dshHome.trim()) {
    return join(dshHome.trim(), "storages", PLUGIN_NAME);
  }
  return join(homedir(), ".dsh", "storages", PLUGIN_NAME);
}
var CachePilotStore = class {
  vaultDir;
  settingsPath;
  telemetryPath;
  pricingPath;
  tracker;
  settings;
  ema;
  spendLog;
  pricingCache;
  sessions = /* @__PURE__ */ new Map();
  lastActiveSessionId = null;
  constructor(opts) {
    this.vaultDir = opts.vaultDir ? opts.vaultDir : resolveVaultDir();
    this.settingsPath = join(this.vaultDir, "settings.json");
    this.telemetryPath = join(this.vaultDir, "telemetry.json");
    this.pricingPath = join(this.vaultDir, "pricing-cache.json");
    this.tracker = opts.tracker;
    const persistedSettings = safeReadJson(this.settingsPath, this.tracker);
    this.settings = resolveSettings({
      ...DEFAULT_SETTINGS,
      ...opts.initialConfig ?? {},
      ...persistedSettings ?? {}
    });
    const persistedTelemetry = safeReadJson(this.telemetryPath, this.tracker);
    this.ema = resolveEmaStats(persistedTelemetry?.ema ?? DEFAULT_EMA_PRIORS);
    this.spendLog = Array.isArray(persistedTelemetry?.spendLog) ? persistedTelemetry.spendLog.filter(
      (e) => Boolean(e) && typeof e.ts === "number" && Number.isFinite(e.ts) && typeof e.usd === "number" && Number.isFinite(e.usd) && e.usd >= 0
    ) : [];
    const persistedPricing = safeReadJson(this.pricingPath, this.tracker);
    this.pricingCache = {
      updatedAt: typeof persistedPricing?.updatedAt === "string" ? persistedPricing.updatedAt : null,
      models: persistedPricing?.models && typeof persistedPricing.models === "object" ? persistedPricing.models : {}
    };
  }
  getSettings() {
    return this.settings;
  }
  saveSettings(next) {
    this.settings = next;
    atomicWriteJson(this.settingsPath, next, this.tracker);
  }
  getEma() {
    return this.ema;
  }
  setEma(next) {
    this.ema = next;
    this.persistTelemetry();
  }
  recordSpend(usd, nowMs = Date.now()) {
    if (!Number.isFinite(usd) || usd <= 0) return;
    this.spendLog.push({ ts: nowMs, usd });
    const cutoff = nowMs - RETENTION_WINDOW_MS;
    if (this.spendLog.length > 200) {
      this.spendLog = this.spendLog.filter((e) => e.ts >= cutoff);
    }
    this.persistTelemetry();
  }
  getRollingWeekendUsd(nowMs = Date.now()) {
    const cutoff = nowMs - WEEKEND_WINDOW_MS;
    let sum = 0;
    for (const entry of this.spendLog) {
      if (entry.ts >= cutoff) sum += entry.usd;
    }
    return Math.round(sum * 1e4) / 1e4;
  }
  getPricingCache() {
    return this.pricingCache;
  }
  savePricingCache(next) {
    this.pricingCache = next;
    atomicWriteJson(this.pricingPath, next, this.tracker);
  }
  getSession(sessionId) {
    return this.sessions.get(sessionId);
  }
  upsertSession(telemetry) {
    this.sessions.set(telemetry.sessionId, telemetry);
    this.lastActiveSessionId = telemetry.sessionId;
  }
  getActiveSession(preferredSessionId) {
    const cleanId = typeof preferredSessionId === "string" ? preferredSessionId.trim() : "";
    if (cleanId) {
      return this.sessions.get(cleanId) ?? null;
    }
    if (this.lastActiveSessionId && this.sessions.has(this.lastActiveSessionId)) {
      return this.sessions.get(this.lastActiveSessionId) ?? null;
    }
    return null;
  }
  getSessionCount() {
    return this.sessions.size;
  }
  persistTelemetry() {
    atomicWriteJson(
      this.telemetryPath,
      { ema: this.ema, spendLog: this.spendLog },
      this.tracker
    );
  }
};

// src/host/index.ts
var name = PLUGIN_NAME;
var inject = [];
function extractContextWindow(item) {
  const nested = item.context?.contextWindow;
  if (typeof nested === "number" && Number.isFinite(nested) && nested > 0) {
    return Math.round(nested);
  }
  const flat = item.contextWindow;
  if (typeof flat === "number" && Number.isFinite(flat) && flat > 0) {
    return Math.round(flat);
  }
  return void 0;
}
function extractReasoningEfforts(item, treatAbsentAsNonReasoning) {
  if (item.reasoning && typeof item.reasoning === "object" && Array.isArray(item.reasoning.efforts)) {
    const out = [];
    for (const entry of item.reasoning.efforts) {
      if (entry && typeof entry === "object" && typeof entry.id === "string" && entry.id.trim()) {
        out.push(entry.id.trim());
      }
    }
    return out;
  }
  return treatAbsentAsNonReasoning ? [] : void 0;
}
function normalizeCallableModels(raw, fallbackProvider, fallbackBaseUrl, capabilitiesCache) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const provider = typeof item.provider === "string" && item.provider.trim() || (typeof fallbackProvider === "string" ? fallbackProvider.trim() : "");
    const model = typeof item.model === "string" && item.model.trim() || typeof item.id === "string" && item.id.trim() || "";
    if (!provider || !model) continue;
    const id = `${provider}:${model}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const baseUrl = (typeof item.baseUrl === "string" ? item.baseUrl : null) ?? fallbackBaseUrl ?? null;
    const local = isLocalProvider(provider, baseUrl);
    const display = typeof item.label === "string" && item.label.trim() || typeof item.name === "string" && item.name.trim() || `${model} (${provider})`;
    const cached = capabilitiesCache?.get(id);
    const contextWindow = cached?.contextWindow ?? extractContextWindow(item) ?? 2e5;
    const reasoningEfforts = cached?.reasoningEfforts ?? extractReasoningEfforts(item, false);
    out.push({
      id,
      provider,
      model,
      label: display,
      contextWindow,
      isLocal: local,
      tier: detectPricingTier(provider, model, baseUrl),
      ...reasoningEfforts !== void 0 ? { reasoningEfforts } : {}
    });
  }
  return out;
}
function readNum(obj, ...keys) {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
  }
  return 0;
}
function extractStreamUsage(stream) {
  if (!Array.isArray(stream)) return null;
  for (let i = stream.length - 1; i >= 0; i -= 1) {
    const chunk = stream[i];
    if (chunk && typeof chunk === "object" && chunk.type === "usage" && chunk.usage && typeof chunk.usage === "object") {
      return chunk.usage;
    }
  }
  return null;
}
function extractSessionMeta(session) {
  if (!session || typeof session !== "object") {
    return { sessionId: null, cwd: null, provider: null, model: null };
  }
  const s = session;
  const header = s.header && typeof s.header === "object" ? s.header : null;
  const sessionId = typeof s.id === "string" && s.id || typeof s.sessionId === "string" && s.sessionId || typeof header?.id === "string" && header.id || null;
  const rawCwd = typeof header?.cwd === "string" && header.cwd || typeof s.cwd === "string" && s.cwd || null;
  const cwd = rawCwd && rawCwd !== "/" ? rawCwd : null;
  const provider = typeof header?.provider === "string" && header.provider || typeof s.provider === "string" && s.provider || null;
  const model = typeof header?.model === "string" && header.model || typeof s.model === "string" && s.model || null;
  return { sessionId, cwd, provider, model };
}
function extractUsageFromEvent(arg1, arg2, lastKnownRoutes) {
  const hasTwoArgs = arg2 !== void 0 && arg2 !== null && typeof arg2 === "object";
  const sessionMeta = hasTwoArgs ? extractSessionMeta(arg1) : { sessionId: null, cwd: null, provider: null, model: null };
  const rawEv = hasTwoArgs ? arg2 : arg1;
  if (!rawEv || typeof rawEv !== "object") return null;
  const evType = typeof rawEv.type === "string" ? rawEv.type : "";
  const data = rawEv.data && typeof rawEv.data === "object" ? rawEv.data : null;
  const msg = data ?? (rawEv.message && typeof rawEv.message === "object" ? rawEv.message : rawEv);
  const sessionId = sessionMeta.sessionId || typeof rawEv.sessionId === "string" && rawEv.sessionId || typeof msg.sessionId === "string" && msg.sessionId || "default";
  const routeObj = msg.route && typeof msg.route === "object" ? msg.route : null;
  const evProvider = typeof routeObj?.provider === "string" && routeObj.provider || typeof msg.provider === "string" && msg.provider || typeof rawEv.provider === "string" && rawEv.provider || sessionMeta.provider;
  const evModel = typeof routeObj?.model === "string" && routeObj.model || typeof msg.model === "string" && msg.model || typeof rawEv.model === "string" && rawEv.model || sessionMeta.model;
  if (evProvider && evModel) {
    lastKnownRoutes.set(sessionId, { provider: evProvider, model: evModel });
  }
  if (evType && evType !== "assistant/message" && evType !== "assistant/attempt" && evType !== "compaction" && evType !== "compaction/end") {
    return null;
  }
  const usage = (msg.usage && typeof msg.usage === "object" ? msg.usage : null) ?? (rawEv.usage && typeof rawEv.usage === "object" ? rawEv.usage : null) ?? extractStreamUsage(msg.stream);
  if (!usage) return null;
  const cwd = sessionMeta.cwd ?? (typeof rawEv.cwd === "string" && rawEv.cwd && rawEv.cwd !== "/" ? rawEv.cwd : null) ?? (typeof msg.cwd === "string" && msg.cwd && msg.cwd !== "/" ? msg.cwd : null);
  const cachedRoute = lastKnownRoutes.get(sessionId);
  const provider = evProvider || cachedRoute?.provider || "openrouter";
  const model = evModel || cachedRoute?.model || "google/gemini-4-neon:floor";
  const cachedInputTokens = readNum(
    usage,
    "cacheReadTokens",
    "cacheRead",
    "cache_read_input_tokens",
    "cached_tokens",
    "cachedInputTokens",
    "cacheReadInputTokens"
  );
  const rawInput = readNum(usage, "inputTokens", "input", "input_tokens", "prompt_tokens");
  const explicitUncached = readNum(usage, "uncachedInputTokens", "uncached_input_tokens");
  const uncachedInputTokens = explicitUncached > 0 ? explicitUncached : rawInput >= cachedInputTokens && cachedInputTokens > 0 && usage.prompt_tokens !== void 0 ? rawInput - cachedInputTokens : rawInput;
  const outputTokens = readNum(usage, "outputTokens", "output", "output_tokens", "completion_tokens");
  if (uncachedInputTokens === 0 && cachedInputTokens === 0 && outputTokens === 0) return null;
  const isCompaction = rawEv.purpose === "compaction" || msg.purpose === "compaction" || evType === "compaction" || evType === "compaction/end";
  return {
    sessionId,
    cwd,
    provider,
    model,
    uncachedInputTokens,
    cachedInputTokens,
    outputTokens,
    isCompaction
  };
}
function apply(ctx, rawConfig) {
  const tracker = createObserverErrorTracker(ctx, PLUGIN_NAME);
  const store = new CachePilotStore({
    initialConfig: rawConfig ?? safeGet(ctx, "config") ?? null,
    tracker
  });
  let llmSvc = safeGet(ctx, "llm");
  const modelInfoCache = /* @__PURE__ */ new Map();
  const modelInfoInflight = /* @__PURE__ */ new Map();
  const resolveModelCapabilities = async (provider, model) => {
    if (!provider || !model) return void 0;
    const key = `${provider}:${model}`;
    const cached = modelInfoCache.get(key);
    if (cached) return cached;
    if (!llmSvc || typeof llmSvc.resolveModelInfo !== "function") return void 0;
    const existing = modelInfoInflight.get(key);
    if (existing) return existing;
    const pending = (async () => {
      try {
        const resolved = await llmSvc.resolveModelInfo(provider, model);
        if (!resolved || typeof resolved !== "object") return void 0;
        const entry = {
          contextWindow: extractContextWindow(resolved),
          reasoningEfforts: extractReasoningEfforts(resolved, true) ?? []
        };
        modelInfoCache.set(key, entry);
        return entry;
      } catch {
        return void 0;
      } finally {
        modelInfoInflight.delete(key);
      }
    })();
    modelInfoInflight.set(key, pending);
    return pending;
  };
  const collectPriorityModelKeys = () => {
    const keys = /* @__PURE__ */ new Set();
    const settings = store.getSettings();
    for (const id of [settings.normalModelId, settings.compactionModelId, settings.localModelId]) {
      if (id && id.trim()) keys.add(id.trim().toLowerCase());
    }
    const active = store.getActiveSession();
    if (active?.provider && active?.model) {
      keys.add(`${active.provider}:${active.model}`.toLowerCase());
    }
    return keys;
  };
  const enrichCallableModels = async (models) => {
    if (!llmSvc || typeof llmSvc.resolveModelInfo !== "function" || models.length === 0) {
      return models;
    }
    const priorityKeys = collectPriorityModelKeys();
    const eager = models.length <= 30;
    const toResolve = models.filter((m) => {
      if (modelInfoCache.has(m.id)) return false;
      if (eager) return true;
      return priorityKeys.has(m.id.toLowerCase()) || priorityKeys.has(m.model.toLowerCase());
    });
    if (toResolve.length > 0) {
      await Promise.allSettled(toResolve.map((m) => resolveModelCapabilities(m.provider, m.model)));
    }
    return models.map((m) => {
      const cap = modelInfoCache.get(m.id);
      if (!cap) return m;
      return {
        ...m,
        contextWindow: cap.contextWindow ?? m.contextWindow,
        reasoningEfforts: cap.reasoningEfforts
      };
    });
  };
  const getCallableModels = async () => {
    if (!llmSvc || typeof llmSvc.listModels !== "function") return [];
    try {
      if (typeof llmSvc.listProviders === "function") {
        const providers = await llmSvc.listProviders();
        const all = [];
        const seen = /* @__PURE__ */ new Set();
        for (const p of providers ?? []) {
          if (!p || typeof p.id !== "string" || !p.id.trim()) continue;
          try {
            const models = await llmSvc.listModels(p.id);
            const normalized = normalizeCallableModels(models, p.id, p.baseUrl ?? null, modelInfoCache);
            const enriched = await enrichCallableModels(normalized);
            for (const m of enriched) {
              if (!seen.has(m.id)) {
                seen.add(m.id);
                all.push(m);
              }
            }
          } catch (err) {
            tracker.record(`llm.listModels(${p.id})`, err);
          }
        }
        return all;
      }
      const raw = await llmSvc.listModels();
      return enrichCallableModels(normalizeCallableModels(raw, void 0, void 0, modelInfoCache));
    } catch (err) {
      tracker.record("llm.listModels", err);
      return [];
    }
  };
  let cachedCallableModels = [];
  const refreshCallableModels = async () => {
    cachedCallableModels = await getCallableModels();
    return cachedCallableModels;
  };
  const buildState = async (preferredSessionId) => {
    const nowMs = Date.now();
    const settings = store.getSettings();
    const callableModels = await refreshCallableModels();
    const pricingCache = store.getPricingCache();
    const hasLive = Object.keys(pricingCache.models).length > 0;
    const activeSession = store.getActiveSession(preferredSessionId);
    let normalProvider = activeSession?.provider ?? "openrouter";
    let normalModel = activeSession?.model ?? "google/gemini-4-neon:floor";
    if (!activeSession && settings.normalModelId) {
      const idx = settings.normalModelId.indexOf(":");
      if (idx > 0) {
        normalProvider = settings.normalModelId.slice(0, idx);
        normalModel = settings.normalModelId.slice(idx + 1);
      } else {
        normalModel = settings.normalModelId;
      }
    } else if (!activeSession && callableModels.length > 0) {
      const preferred = callableModels.find((m) => !m.isLocal && m.provider === "openrouter") ?? callableModels.find((m) => !m.isLocal) ?? callableModels[0];
      normalProvider = preferred.provider;
      normalModel = preferred.model;
    }
    const normalPricing = resolveModelPricing(normalProvider, normalModel, pricingCache.models);
    let compactionPricing = null;
    if (settings.compactionModelId) {
      const idx = settings.compactionModelId.indexOf(":");
      const cp = idx > 0 ? settings.compactionModelId.slice(0, idx) : "openrouter";
      const cm = idx > 0 ? settings.compactionModelId.slice(idx + 1) : settings.compactionModelId;
      compactionPricing = resolveModelPricing(cp, cm, pricingCache.models);
    }
    const warmth = computeWarmthSnapshot({
      nowMs,
      lastRequestAt: activeSession?.lastRequestAt ?? null,
      lastContextTokens: activeSession?.lastContextTokens ?? 0,
      modelSwitched: activeSession?.modelSwitched ?? false,
      pricing: normalPricing,
      settings
    });
    const ema = store.getEma();
    const optimum = computeOptimum({
      normalPricing,
      compactionPricing,
      ema,
      settings
    });
    const guardSid = activeSession?.sessionId ?? (preferredSessionId?.trim() || "default");
    const guard = toGuardSnapshot(getGuardState(guardSid), settings);
    return {
      plugin: PLUGIN_NAME,
      version: PLUGIN_VERSION,
      nowMs,
      settings,
      pricingSource: normalPricing.tier === "local" ? "local" : hasLive ? "live" : "fallback",
      pricingUpdatedAt: pricingCache.updatedAt,
      callableModels,
      missingRecommendations: findMissingRecommendations(callableModels),
      activeSession,
      warmth,
      rollingWeekendUsd: store.getRollingWeekendUsd(nowMs),
      ema,
      optimum,
      guard,
      nextCompactionOverride,
      observerErrors: tracker.snapshot().observerErrors
    };
  };
  const guardStates = /* @__PURE__ */ new Map();
  const getGuardState = (sid) => {
    let s = guardStates.get(sid);
    if (!s) {
      s = createInitialGuardState();
      guardStates.set(sid, s);
    }
    return s;
  };
  let nextCompactionOverride = "auto";
  const lastAutoCompactAt = /* @__PURE__ */ new Map();
  const compactionStartedAt = /* @__PURE__ */ new Map();
  withOptionalService(ctx, "llm", (innerCtx, svc) => {
    llmSvc = svc;
    void refreshCallableModels();
    const streamHandler = createCompactionRouterHandler({
      resolveRoute: (options) => {
        if (options.purpose === "compaction") {
          const sid = typeof options.sessionId === "string" && options.sessionId ? options.sessionId : "__latest__";
          compactionStartedAt.set(sid, Date.now());
        }
        const settings = store.getSettings();
        const session = store.getActiveSession(
          typeof options.sessionId === "string" ? options.sessionId : null
        );
        const pricing = resolveModelPricing(
          typeof options.provider === "string" ? options.provider : session?.provider ?? "openrouter",
          typeof options.model === "string" ? options.model : session?.model ?? "google/gemini-4-neon:floor",
          store.getPricingCache().models
        );
        const warmth = computeWarmthSnapshot({
          nowMs: Date.now(),
          lastRequestAt: session?.lastRequestAt ?? null,
          lastContextTokens: session?.lastContextTokens ?? 0,
          modelSwitched: session?.modelSwitched ?? false,
          pricing,
          settings
        });
        const optProvider = typeof options.provider === "string" ? options.provider : "";
        const optModel = typeof options.model === "string" ? options.model : "";
        if (optProvider && optModel && !modelInfoCache.has(`${optProvider}:${optModel}`)) {
          void resolveModelCapabilities(optProvider, optModel);
        }
        const routeModels = cachedCallableModels.map((m) => {
          const cap = modelInfoCache.get(m.id);
          if (!cap) return m;
          return {
            ...m,
            contextWindow: cap.contextWindow ?? m.contextWindow,
            reasoningEfforts: cap.reasoningEfforts
          };
        });
        return decideCompactionRoute({
          options,
          warmthState: warmth.state,
          estimatedContextTokens: session?.lastContextTokens ?? 0,
          settings,
          callableModels: routeModels,
          nextCompactionOverride
        });
      },
      onDecision: (decision) => {
        if (nextCompactionOverride !== "auto" && (decision.reason === "override-local" || decision.reason === "override-cheap" || decision.reason === "override-self")) {
          nextCompactionOverride = "auto";
        }
      },
      getRuntime: () => llmSvc,
      onWarn: (msg) => tracker.record("llm/stream", msg)
    });
    const disposeStream = innerCtx.on(
      "llm/stream",
      function handleCachePilotStream(options, next) {
        const settings = store.getSettings();
        if (settings.uiMode === "off") {
          return next();
        }
        if (settings.guardEnabled && options && options.purpose !== "compaction") {
          const sid = typeof options.sessionId === "string" && options.sessionId.trim() || store.getActiveSession(null)?.sessionId || "default";
          const tripped = guardStates.get(sid)?.tripped ?? null;
          if (tripped) {
            throw new RunawayGuardError(tripped);
          }
        }
        return streamHandler.call(this, options, next);
      },
      { global: true }
    );
    innerCtx.effect(() => disposeStream, `${PLUGIN_NAME}: llm/stream`);
  });
  const disposePreStep = ctx.on(
    "agent/pre-step",
    async (payload, next) => {
      try {
        const settings = store.getSettings();
        if (settings.uiMode !== "off" && settings.controlMode === "auto") {
          const p = payload && typeof payload === "object" ? payload : null;
          const agent = p?.agent;
          const signal = p?.signal;
          if (agent && !signal?.aborted) {
            const meta = extractSessionMeta(agent.session);
            const sid = meta.sessionId;
            const session = sid ? store.getSession(sid) : null;
            if (sid && session && session.lastContextTokens > 0) {
              const nowMs = Date.now();
              const lastAuto = lastAutoCompactAt.get(sid) ?? 0;
              if (nowMs - lastAuto >= 3e4) {
                const pricingCache = store.getPricingCache();
                const normalPricing = resolveModelPricing(session.provider, session.model, pricingCache.models);
                let compactionPricing = null;
                if (settings.compactionModelId) {
                  const idx = settings.compactionModelId.indexOf(":");
                  const cp = idx > 0 ? settings.compactionModelId.slice(0, idx) : "openrouter";
                  const cm = idx > 0 ? settings.compactionModelId.slice(idx + 1) : settings.compactionModelId;
                  compactionPricing = resolveModelPricing(cp, cm, pricingCache.models);
                }
                const optimum = computeOptimum({
                  normalPricing,
                  compactionPricing,
                  ema: store.getEma(),
                  settings
                });
                if (session.lastContextTokens >= optimum.activeThresholdTokens) {
                  const compactionSvc = safeGet(ctx, "compaction");
                  if (compactionSvc && typeof compactionSvc.compactIfNeeded === "function") {
                    lastAutoCompactAt.set(sid, nowMs);
                    await compactionSvc.compactIfNeeded(agent, "context-overflow", signal);
                  }
                }
              }
            }
          }
        }
      } catch (err) {
        tracker.record("agent/pre-step", err);
      }
      return next();
    },
    { global: true }
  );
  ctx.effect(() => disposePreStep, `${PLUGIN_NAME}: agent/pre-step`);
  const lastKnownRoutes = /* @__PURE__ */ new Map();
  const disposeSessionEvent = ctx.on(
    "session/event",
    (arg1, arg2) => {
      try {
        const settings = store.getSettings();
        if (settings.uiMode === "off") return;
        const hasTwoArgs = arg2 !== void 0 && arg2 !== null && typeof arg2 === "object";
        const sessionMeta = hasTwoArgs ? extractSessionMeta(arg1) : { sessionId: null, cwd: null, provider: null, model: null };
        const rawEv = hasTwoArgs ? arg2 : arg1;
        if (rawEv && typeof rawEv === "object") {
          const evType = typeof rawEv.type === "string" ? rawEv.type : "";
          const data = rawEv.data && typeof rawEv.data === "object" ? rawEv.data : null;
          const msg = data ?? rawEv;
          const sid = sessionMeta.sessionId || typeof rawEv.sessionId === "string" && rawEv.sessionId || typeof msg.sessionId === "string" && msg.sessionId || "default";
          if (evType === "user/message") {
            guardStates.set(sid, onGuardUserMessage(getGuardState(sid)));
          } else if (evType === "image/offload") {
            const existing = store.getSession(sid);
            const route = lastKnownRoutes.get(sid);
            const provider = existing?.provider ?? route?.provider ?? "openrouter";
            guardStates.set(
              sid,
              onGuardImageOffload(getGuardState(sid), {
                contextTokens: existing?.lastContextTokens ?? 0,
                isLocal: isLocalProvider(provider),
                settings,
                nowMs: Date.now()
              })
            );
          } else if (evType === "tool/call") {
            const toolName = typeof msg.name === "string" && msg.name || typeof rawEv.name === "string" && rawEv.name || typeof rawEv.tool === "string" && rawEv.tool || "";
            if (toolName === "read_image") {
              let filePath = null;
              const rawArgs = msg.arguments ?? rawEv.arguments;
              if (typeof rawArgs === "string") {
                try {
                  const parsedArgs = JSON.parse(rawArgs);
                  if (typeof parsedArgs.file_path === "string") filePath = parsedArgs.file_path;
                } catch {
                }
              } else if (rawArgs && typeof rawArgs === "object") {
                const fp = rawArgs.file_path;
                if (typeof fp === "string") filePath = fp;
              }
              const existing = store.getSession(sid);
              const route = lastKnownRoutes.get(sid);
              const provider = existing?.provider ?? route?.provider ?? "openrouter";
              guardStates.set(
                sid,
                onGuardToolCall(getGuardState(sid), {
                  toolName,
                  filePath,
                  contextTokens: existing?.lastContextTokens ?? 0,
                  isLocal: isLocalProvider(provider),
                  settings,
                  nowMs: Date.now()
                })
              );
            }
          }
        }
        const parsed = extractUsageFromEvent(arg1, arg2, lastKnownRoutes);
        if (!parsed) return;
        if (parsed.provider && parsed.model && !modelInfoCache.has(`${parsed.provider}:${parsed.model}`)) {
          void resolveModelCapabilities(parsed.provider, parsed.model);
        }
        const nowMs = Date.now();
        const pricing = resolveModelPricing(parsed.provider, parsed.model, store.getPricingCache().models);
        const cost = calculateUsageCost(
          {
            uncachedInputTokens: parsed.uncachedInputTokens,
            cachedInputTokens: parsed.cachedInputTokens,
            outputTokens: parsed.outputTokens
          },
          pricing
        );
        const prev = store.getSession(parsed.sessionId);
        const totalCtx = parsed.uncachedInputTokens + parsed.cachedInputTokens;
        const prevModelKey = prev ? `${prev.provider}:${prev.model}` : null;
        const nextModelKey = `${parsed.provider}:${parsed.model}`;
        const modelSwitched = prevModelKey !== null && prevModelKey !== nextModelKey;
        const idleSec = prev?.lastRequestAt != null ? Math.max(0, (nowMs - prev.lastRequestAt) / 1e3) : 0;
        const wasColdPause = prev?.lastRequestAt != null && idleSec >= settings.warmRedSec;
        const cacheHitRatio = totalCtx > 0 ? parsed.cachedInputTokens / totalCtx : void 0;
        const nextSession = {
          sessionId: parsed.sessionId,
          cwd: parsed.cwd ?? prev?.cwd ?? null,
          provider: parsed.provider,
          model: parsed.model,
          lastRequestAt: nowMs,
          lastContextTokens: totalCtx,
          uncachedInputTokens: (prev?.uncachedInputTokens ?? 0) + parsed.uncachedInputTokens,
          cachedInputTokens: (prev?.cachedInputTokens ?? 0) + parsed.cachedInputTokens,
          outputTokens: (prev?.outputTokens ?? 0) + parsed.outputTokens,
          uncachedCostUsd: round62((prev?.uncachedCostUsd ?? 0) + cost.uncachedCostUsd),
          cachedCostUsd: round62((prev?.cachedCostUsd ?? 0) + cost.cachedCostUsd),
          outputCostUsd: round62((prev?.outputCostUsd ?? 0) + cost.outputCostUsd),
          totalCostUsd: round62((prev?.totalCostUsd ?? 0) + cost.totalCostUsd),
          stepCount: (prev?.stepCount ?? 0) + 1,
          compactionCount: (prev?.compactionCount ?? 0) + (parsed.isCompaction ? 1 : 0),
          modelSwitched
        };
        store.upsertSession(nextSession);
        store.recordSpend(cost.totalCostUsd, nowMs);
        guardStates.set(
          parsed.sessionId,
          onGuardUsageStep(getGuardState(parsed.sessionId), {
            stepCostUsd: cost.totalCostUsd,
            sessionTotalCostUsd: nextSession.totalCostUsd,
            uncachedInputTokens: parsed.uncachedInputTokens,
            cachedInputTokens: parsed.cachedInputTokens,
            isCompaction: parsed.isCompaction,
            wasColdPause,
            modelSwitched,
            settings,
            nowMs
          })
        );
        if (!parsed.isCompaction) {
          const deltaTokens = prev && totalCtx > prev.lastContextTokens ? totalCtx - prev.lastContextTokens : parsed.outputTokens + 2e3;
          const nextEma = updateEmaStats(store.getEma(), {
            deltaTokens,
            outputTokens: parsed.outputTokens,
            wasColdPause,
            observedIdleSec: prev?.lastRequestAt != null ? idleSec : void 0,
            cacheHitRatio,
            nowIso: new Date(nowMs).toISOString()
          });
          store.setEma(nextEma);
        } else if (parsed.outputTokens > 0) {
          const startedAt = compactionStartedAt.get(parsed.sessionId) ?? compactionStartedAt.get("__latest__") ?? null;
          compactionStartedAt.delete(parsed.sessionId);
          compactionStartedAt.delete("__latest__");
          const durationSec = startedAt != null ? Math.max(0.1, (nowMs - startedAt) / 1e3) : null;
          const nextEma = updateCompactionOutputEma(
            store.getEma(),
            parsed.outputTokens,
            new Date(nowMs).toISOString(),
            durationSec
          );
          store.setEma(nextEma);
        }
      } catch (err) {
        tracker.record("session/event", err);
      }
    },
    { global: true }
  );
  ctx.effect(() => disposeSessionEvent, `${PLUGIN_NAME}: session/event`);
  withOptionalService(ctx, "webServer", (innerCtx, webServer) => {
    registerCachePilotRoutes(innerCtx, webServer, {
      store,
      tracker,
      buildState,
      onGuardOverride: (sessionId, extraUsd) => {
        const sid = sessionId?.trim() || store.getActiveSession(null)?.sessionId || "default";
        guardStates.set(sid, applyGuardOverride(getGuardState(sid), extraUsd));
      },
      onCompactionOverride: (mode) => {
        nextCompactionOverride = mode;
      }
    });
  });
  if (process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC !== "1") {
    const timer = setTimeout(() => {
      if (store.getSettings().uiMode === "off") return;
      void syncOpenRouterPricing({ store, force: false, tracker });
    }, 150);
    timer.unref?.();
    ctx.effect(() => () => clearTimeout(timer), `${PLUGIN_NAME}: passive pricing sync`);
  }
}
function round62(n) {
  return Math.round(n * 1e6) / 1e6;
}
export {
  apply,
  inject,
  name
};
//# sourceMappingURL=index.js.map
