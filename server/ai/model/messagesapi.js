// Anthropic's Messages API. The differences from the OpenAI shape are the system
// prompt (top level, not a message), the required max_tokens, and the SSE event
// names, all of which are absorbed here.
import { ModelError } from "./chatapi.js";

const VERSION = "2023-06-01";

function split(messages) {
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const turns = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: message.content }));
  return { system, turns };
}

async function failure(response) {
  let detail = "";
  try {
    const payload = await response.json();
    detail = payload?.error?.message || "";
  } catch {
    detail = await response.text().catch(() => "");
  }
  throw new ModelError(`Anthropic returned status ${response.status}.${detail ? ` ${String(detail).slice(0, 300)}` : ""}`, {
    statusCode: response.status === 429 ? 429 : response.status === 401 ? 401 : 502,
    code: response.status === 401 ? "invalid_api_key" : "provider_error",
    retryable: response.status === 429 || response.status >= 500,
  });
}

function request(config, messages, options) {
  const { system, turns } = split(messages);
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": VERSION,
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: options.maxTokens,
      temperature: options.temperature,
      ...(system ? { system } : {}),
      messages: turns,
      stream: Boolean(options.stream),
    }),
    signal: AbortSignal.timeout(options.stream ? config.timeoutMs * 4 : config.timeoutMs),
  };
}

export async function complete(config, messages, options) {
  const response = await fetch(`${config.baseUrl}/messages`, request(config, messages, { ...options, stream: false }));
  if (!response.ok) await failure(response);
  const payload = await response.json();
  const text = (payload.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  if (!text.trim()) throw new ModelError("Anthropic returned an empty answer.");
  return { content: text, usage: payload.usage || null, model: payload.model || config.model };
}

export async function* stream(config, messages, options) {
  const response = await fetch(`${config.baseUrl}/messages`, request(config, messages, { ...options, stream: true }));
  if (!response.ok) await failure(response);
  if (!response.body) throw new ModelError("Anthropic returned an empty stream.");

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
        try {
          const parsed = JSON.parse(line.slice(5).trim());
          if (parsed.type === "content_block_delta" && parsed.delta?.type === "text_delta") {
            yield parsed.delta.text;
          }
        } catch {
          continue;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
