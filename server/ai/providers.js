import { aiConfig, llmConfigured } from "./config.js";

export class ProviderError extends Error {
  constructor(message, { statusCode = 502, code = "provider_error" } = {}) {
    super(message);
    this.name = "ProviderError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function requireProvider() {
  if (!llmConfigured()) {
    throw new ProviderError("No language model is configured. Set AI_PROVIDER and AI_API_KEY.", {
      statusCode: 503,
      code: "provider_not_configured",
    });
  }
}

function requestOptions(body) {
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${aiConfig.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(aiConfig.timeoutMs),
  };
}

async function failure(response) {
  let detail = "";
  try {
    const payload = await response.json();
    detail = payload?.error?.message || "";
  } catch {
    detail = await response.text().catch(() => "");
  }
  const reason = detail ? ` The provider said: ${String(detail).slice(0, 300)}` : "";
  throw new ProviderError(`The language model request failed with status ${response.status}.${reason}`, {
    statusCode: response.status === 429 ? 429 : 502,
  });
}

export async function chatComplete(messages, { temperature = aiConfig.temperature, maxTokens = aiConfig.maxTokens, jsonMode = false } = {}) {
  requireProvider();
  const body = {
    model: aiConfig.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: false,
  };
  if (jsonMode) body.response_format = { type: "json_object" };
  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, requestOptions(body));
  if (!response.ok) await failure(response);
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ProviderError("The language model returned an empty answer.", { statusCode: 502 });
  }
  return {
    content,
    usage: payload.usage || null,
    model: payload.model || aiConfig.model,
  };
}

export async function* streamChat(messages, { temperature = aiConfig.temperature, maxTokens = aiConfig.maxTokens } = {}) {
  requireProvider();
  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, requestOptions({
    model: aiConfig.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: true,
  }));
  if (!response.ok) await failure(response);
  if (!response.body) throw new ProviderError("The language model stream was empty.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n");
      while (boundary >= 0) {
        const line = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 1);
        boundary = buffer.indexOf("\n");
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          continue;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function embedTexts(texts) {
  if (!llmConfigured() || texts.length === 0) return null;
  try {
    const response = await fetch(`${aiConfig.baseUrl}/embeddings`, requestOptions({
      model: aiConfig.embeddingModel,
      input: texts,
    }));
    if (!response.ok) return null;
    const payload = await response.json();
    const vectors = (payload.data || []).map((item) => item.embedding);
    return vectors.length === texts.length ? vectors : null;
  } catch {
    return null;
  }
}
