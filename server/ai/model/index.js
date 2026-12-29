// The single entry point for language models, speech and embeddings.
//
// Configuration resolves in one order: what an administrator saved in the
// workspace, then the environment. A provider that has no key is not "configured",
// and the caller is told so instead of being sent a request that cannot succeed.
import { read } from "../store.js";
import { ModelError } from "./chatapi.js";
import * as chatapi from "./chatapi.js";
import * as messagesapi from "./messagesapi.js";
import * as generateapi from "./generateapi.js";
import { PROVIDERS, providerInfo } from "./registry.js";
import { synthesise, speechProviderStatus, voiceCoverage, voiceFor, probeEdge } from "./voice.js";

export { ModelError };
export { synthesise, speechProviderStatus, voiceCoverage, voiceFor, probeEdge };

const PROTOCOLS = {
  openai: chatapi,
  anthropic: messagesapi,
  google: generateapi,
};

const DEFAULTS = {
  temperature: 0.3,
  maxTokens: 1600,
  timeoutMs: 45000,
  embeddingModel: "",
};

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function envKey(info) {
  if (!info) return "";
  const names = [info.keyEnv, ...(info.keyEnvAliases || [])].filter(Boolean);
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return "";
}

// Keys are written once by an administrator and then only read server-side; the
// client receives a masked form so a screenshot cannot leak a token.
export function maskKey(key) {
  const value = String(key || "");
  if (!value) return "";
  if (value.length <= 8) return "••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

export async function loadSettings() {
  const saved = await read((data) => (data.settings && data.settings.llm) || null);
  return saved && typeof saved === "object" ? saved : {};
}

export async function saveSettings(patch, updatedBy = "") {
  const { mutate } = await import("../store.js");
  return mutate((data) => {
    if (!data.settings) data.settings = {};
    const current = data.settings.llm || {};
    const next = { ...current };
    for (const key of ["provider", "model", "baseUrl", "fallbackProvider", "fallbackModel", "fallbackBaseUrl", "voiceProvider"]) {
      if (typeof patch[key] === "string") next[key] = patch[key].trim();
    }
    // Clearing the provider clears the details that described it, so the form and
    // the directory cannot show a model from a provider that is no longer active.
    if (!next.provider) {
      for (const key of ["model", "baseUrl", "apiKey", "fallbackProvider", "fallbackModel", "fallbackBaseUrl", "fallbackApiKey"]) {
        delete next[key];
      }
    }
    if (typeof patch.fallbackApiKey === "string" && !patch.fallbackApiKey.includes("••")) {
      next.fallbackApiKey = patch.fallbackApiKey.trim();
    }
    if (typeof patch.apiKey === "string") {
      // An empty string clears the key; the masked value coming back from the UI is
      // ignored so a round trip cannot overwrite the real key with dots.
      if (!patch.apiKey.includes("••")) next.apiKey = patch.apiKey.trim();
    }
    if (patch.temperature !== undefined) next.temperature = Math.min(1.5, Math.max(0, number(patch.temperature, 0.3)));
    if (patch.maxTokens !== undefined) next.maxTokens = Math.min(8000, Math.max(128, number(patch.maxTokens, 1600)));
    next.updatedAt = new Date().toISOString();
    next.updatedBy = updatedBy;
    data.settings.llm = next;
    return next;
  });
}

function configFor(providerId, { model, apiKey, baseUrl } = {}) {
  const info = providerInfo(providerId);
  if (!info) return null;
  const key = apiKey || envKey(info);
  const url = (baseUrl || info.baseUrl || "").replace(/\/+$/, "");
  const resolvedModel = model || info.defaultModel;
  if (!url || !resolvedModel) return null;
  if (info.keyEnv && !key) return null;
  return {
    id: info.id,
    label: info.label,
    protocol: info.protocol,
    baseUrl: url,
    apiKey: key,
    model: resolvedModel,
    embeddingModel: info.embeddings || "",
    temperature: DEFAULTS.temperature,
    maxTokens: DEFAULTS.maxTokens,
    timeoutMs: DEFAULTS.timeoutMs,
  };
}

// The legacy environment variables (AI_PROVIDER / AI_API_KEY / AI_BASE_URL /
// AI_MODEL) still work, so an existing deployment keeps running after the upgrade.
function legacyConfig() {
  const provider = (process.env.AI_PROVIDER || "").toLowerCase();
  if (!provider || provider === "none") return null;
  const known = providerInfo(provider);
  if (known) {
    return configFor(provider, {
      model: process.env.AI_MODEL || "",
      apiKey: process.env.AI_API_KEY || "",
      baseUrl: process.env.AI_BASE_URL || "",
    });
  }
  const custom = configFor("custom", {
    model: process.env.AI_MODEL || "gpt-4o-mini",
    apiKey: process.env.AI_API_KEY || "",
    baseUrl: process.env.AI_BASE_URL || "",
  });
  return custom;
}

// The answer engine asks "is a model configured?" while composing text, which is
// synchronous. The chain is therefore cached as soon as it is resolved, and warmed
// at boot and whenever an administrator saves new settings.
let cachedChain = null;

export function configuredSync() {
  return Boolean(cachedChain && cachedChain.length);
}

export async function warmCache() {
  cachedChain = await resolveChain();
  return cachedChain;
}

export async function resolveChain() {
  const saved = await loadSettings();
  const chain = [];
  if (saved.provider && saved.provider !== "none") {
    const primary = configFor(saved.provider, {
      model: saved.model,
      apiKey: saved.apiKey,
      baseUrl: saved.baseUrl,
    });
    if (primary) {
      primary.temperature = number(saved.temperature, DEFAULTS.temperature);
      primary.maxTokens = number(saved.maxTokens, DEFAULTS.maxTokens);
      primary.source = "workspace";
      chain.push(primary);
    }
  }
  if (!chain.length) {
    const legacy = legacyConfig();
    if (legacy) {
      legacy.temperature = number(process.env.AI_TEMPERATURE, DEFAULTS.temperature);
      legacy.maxTokens = number(process.env.AI_MAX_TOKENS, DEFAULTS.maxTokens);
      legacy.timeoutMs = number(process.env.AI_TIMEOUT_MS, DEFAULTS.timeoutMs);
      legacy.source = "environment";
      chain.push(legacy);
    }
  }
  const fallbackId = saved.fallbackProvider || process.env.AI_FALLBACK_PROVIDER || "";
  // The same vendor can serve as its own fallback when it points at a different
  // model or host (a local mirror, a second region, a smaller standby model).
  const distinctFallback = !chain[0]
    || fallbackId !== chain[0].id
    || Boolean(saved.fallbackModel || saved.fallbackBaseUrl);
  if (fallbackId && fallbackId !== "none" && distinctFallback) {
    const fallback = configFor(fallbackId, {
      model: saved.fallbackModel || process.env.AI_FALLBACK_MODEL || "",
      apiKey: saved.fallbackApiKey || "",
      baseUrl: saved.fallbackBaseUrl || (fallbackId === saved.provider ? saved.baseUrl : ""),
    });
    if (fallback) {
      fallback.source = "fallback";
      chain.push(fallback);
    }
  }
  cachedChain = chain;
  return chain;
}

export async function llmConfigured() {
  const chain = await resolveChain();
  return chain.length > 0;
}

export async function providerSummary() {
  const chain = await resolveChain();
  const primary = chain[0] || null;
  return {
    configured: Boolean(primary),
    provider: primary?.id || "none",
    providerLabel: primary?.label || "No model configured",
    model: primary?.model || null,
    source: primary?.source || null,
    fallback: chain[1] ? { provider: chain[1].id, providerLabel: chain[1].label, model: chain[1].model } : null,
    embeddings: primary?.embeddingModel || "local-hash",
    speech: speechProviderStatus(),
  };
}

// Administrators can see every provider with its key state, but never the key.
export async function providerDirectory() {
  const saved = await loadSettings();
  const chain = await resolveChain();
  const activeId = chain[0]?.id || null;
  return {
    active: activeId,
    savedProvider: saved.provider || "",
    savedModel: saved.model || "",
    savedBaseUrl: saved.baseUrl || "",
    savedKey: maskKey(saved.apiKey || ""),
    savedKeySource: saved.apiKey ? "workspace" : "",
    temperature: number(saved.temperature, DEFAULTS.temperature),
    maxTokens: number(saved.maxTokens, DEFAULTS.maxTokens),
    fallbackProvider: saved.fallbackProvider || process.env.AI_FALLBACK_PROVIDER || "",
    fallbackBaseUrl: saved.fallbackBaseUrl || "",
    updatedAt: saved.updatedAt || null,
    updatedBy: saved.updatedBy || "",
    providers: PROVIDERS.map((info) => {
      const key = envKey(info);
      return {
        id: info.id,
        label: info.label,
        protocol: info.protocol,
        baseUrl: info.baseUrl,
        keyEnv: info.keyEnv,
        keyUrl: info.keyUrl,
        models: info.models,
        defaultModel: info.defaultModel,
        hasEnvKey: Boolean(key),
        envKeyPreview: maskKey(key),
        supported: { chat: true, embeddings: Boolean(info.embeddings), transcription: Boolean(info.transcription), speech: info.id === "openai" || info.id === "gemini" },
        active: info.id === activeId,
      };
    }),
    speech: { providers: speechProviderStatus(), coverage: voiceCoverage() },
  };
}

function adapterFor(config) {
  const adapter = PROTOCOLS[config.protocol];
  if (!adapter) throw new ModelError(`No adapter speaks the ${config.protocol} protocol.`, { statusCode: 501 });
  return adapter;
}

function chainError(errors) {
  const last = errors[errors.length - 1]?.error;
  const message = errors.length > 1
    ? `Every configured model failed: ${errors.map((entry) => `${entry.provider}: ${entry.error.message}`).join("; ")}`
    : last?.message || "The language model request failed.";
  return new ModelError(message, {
    statusCode: last?.statusCode || 502,
    code: last?.code || "provider_error",
  });
}

export async function chatComplete(messages, options = {}) {
  const chain = await resolveChain();
  if (!chain.length) {
    throw new ModelError("No language model is configured. Add a provider key in the AI teacher settings.", {
      statusCode: 503,
      code: "provider_not_configured",
    });
  }
  const errors = [];
  for (const config of chain) {
    try {
      options.onProvider?.(config);
      return await adapterFor(config).complete(config, messages, {
        temperature: options.temperature ?? config.temperature,
        maxTokens: options.maxTokens ?? config.maxTokens,
      });
    } catch (error) {
      errors.push({ provider: config.id, error });
      if (error.code === "invalid_api_key" && chain.length === 1) throw error;
    }
  }
  throw chainError(errors);
}

export async function* streamChat(messages, options = {}) {
  const chain = await resolveChain();
  if (!chain.length) {
    throw new ModelError("No language model is configured. Add a provider key in the AI teacher settings.", {
      statusCode: 503,
      code: "provider_not_configured",
    });
  }
  const errors = [];
  for (const config of chain) {
    let emitted = false;
    try {
      const iterator = adapterFor(config).stream(config, messages, {
        temperature: options.temperature ?? config.temperature,
        maxTokens: options.maxTokens ?? config.maxTokens,
      });
      for await (const chunk of iterator) {
        if (!emitted) options.onProvider?.(config);
        emitted = true;
        yield chunk;
      }
      return;
    } catch (error) {
      // A stream that already produced text cannot be retried without repeating
      // words the student has seen, so only a clean failure moves to the fallback.
      if (emitted) throw error;
      errors.push({ provider: config.id, error });
    }
  }
  throw chainError(errors);
}

export async function embedTexts(texts) {
  if (!texts.length) return null;
  const chain = await resolveChain();
  const first = chain.find((config) => config.embeddingModel);
  if (!first) return null;
  try {
    return await chatapi.embed(first, texts);
  } catch {
    return null;
  }
}

export async function probeProvider(providerId, { model, apiKey, baseUrl } = {}) {
  const config = configFor(providerId, { model, apiKey, baseUrl });
  if (!config) {
    return { ok: false, error: "That provider needs a base URL, a model and a key before it can be tested." };
  }
  const started = Date.now();
  try {
    const result = await adapterFor(config).complete(config, [
      { role: "system", content: "You are a connectivity test." },
      { role: "user", content: "Reply with the single word: ready" },
    ], { temperature: 0, maxTokens: 16 });
    return { ok: true, ms: Date.now() - started, model: result.model, sample: result.content.slice(0, 80) };
  } catch (error) {
    return { ok: false, ms: Date.now() - started, error: error.message, code: error.code || "provider_error" };
  }
}

export async function transcribeAudio(buffer, { filename = "audio.webm", mimeType = "audio/webm", language } = {}) {
  const chain = await resolveChain();
  const config = chain.find((entry) => providerInfo(entry.id)?.transcription);
  if (!config) {
    const error = new ModelError("Speech recognition needs a provider with a transcription model (OpenAI or Groq).", {
      statusCode: 501,
      code: "provider_not_configured",
    });
    throw error;
  }
  const model = providerInfo(config.id).transcription;
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), filename);
  form.append("model", model);
  if (language) form.append("language", String(language).split("-")[0]);
  const response = await fetch(`${config.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}` },
    body: form,
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) {
    throw new ModelError(`The transcription service returned status ${response.status}.`, {
      statusCode: response.status === 429 ? 429 : 502,
    });
  }
  const payload = await response.json();
  const text = String(payload.text || "").trim();
  if (!text) throw new ModelError("The transcription service returned no text.");
  return { text, duration: payload.duration || null, provider: config.id, model };
}

export async function transcriptionAvailable() {
  const chain = await resolveChain();
  return chain.some((entry) => Boolean(providerInfo(entry.id)?.transcription));
}
