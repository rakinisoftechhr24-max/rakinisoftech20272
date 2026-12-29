// OpenAI-compatible chat completions. This one adapter also serves Groq, Mistral,
// OpenRouter, Ollama and any in-house gateway, because they all expose the same
// route with a different base URL.

export class ModelError extends Error {
  constructor(message, { statusCode = 502, code = "provider_error", retryable = false } = {}) {
    super(message);
    this.name = "ModelError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

function headers(config) {
  const result = { "Content-Type": "application/json" };
  if (config.apiKey) result.Authorization = `Bearer ${config.apiKey}`;
  if (config.provider === "openrouter") {
    result["HTTP-Referer"] = "https://rakini.smart-education";
    result["X-Title"] = "Rakini AI Teacher";
  }
  return result;
}

async function failure(response, provider) {
  let detail = "";
  try {
    const payload = await response.json();
    detail = payload?.error?.message || payload?.message || "";
  } catch {
    detail = await response.text().catch(() => "");
  }
  const reason = detail ? ` ${String(detail).slice(0, 300)}` : "";
  const status = response.status;
  throw new ModelError(`${provider} returned status ${status}.${reason}`, {
    statusCode: status === 429 ? 429 : status === 401 || status === 403 ? 401 : 502,
    code: status === 401 || status === 403 ? "invalid_api_key" : status === 429 ? "rate_limited" : "provider_error",
    retryable: status === 429 || status >= 500,
  });
}

function body(config, messages, { temperature, maxTokens, stream }) {
  const payload = {
    model: config.model,
    messages,
    stream,
    max_tokens: maxTokens,
  };
  // Reasoning models reject a temperature other than the default.
  if (typeof temperature === "number" && !/^o\d/.test(String(config.model))) payload.temperature = temperature;
  return payload;
}

export async function complete(config, messages, options) {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: headers(config),
    body: JSON.stringify(body(config, messages, { ...options, stream: false })),
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) await failure(response, config.label);
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((part) => part?.text || "").join("")
    : content;
  if (typeof text !== "string" || !text.trim()) {
    throw new ModelError(`${config.label} returned an empty answer.`);
  }
  return { content: text, usage: payload.usage || null, model: payload.model || config.model };
}

// DeepSeek/Qwen style gateways sometimes emit `reasoning_content` before the answer;
// only `content` is streamed so the student never sees the scratch pad.
export async function* stream(config, messages, options) {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: headers(config),
    body: JSON.stringify(body(config, messages, { ...options, stream: true })),
    signal: AbortSignal.timeout(config.timeoutMs * 4),
  });
  if (!response.ok) await failure(response, config.label);
  if (!response.body) throw new ModelError(`${config.label} returned an empty stream.`);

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

export async function embed(config, texts) {
  if (!config.embeddingModel) return null;
  const response = await fetch(`${config.baseUrl}/embeddings`, {
    method: "POST",
    headers: headers(config),
    body: JSON.stringify({ model: config.embeddingModel, input: texts }),
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  const vectors = (payload.data || []).map((item) => item.embedding);
  return vectors.length === texts.length ? vectors : null;
}
