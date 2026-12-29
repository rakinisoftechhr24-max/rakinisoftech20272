// Google Gemini's generateContent API: the system prompt is its own field, the
// conversation uses user/model roles, and the key travels as a query parameter.
import { ModelError } from "./chatapi.js";

function payload(messages, options) {
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const contents = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));
  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
    generationConfig: {
      temperature: options.temperature,
      maxOutputTokens: options.maxTokens,
    },
  };
}

function textOf(candidate) {
  return (candidate?.content?.parts || [])
    .map((part) => part.text || "")
    .join("");
}

async function failure(response) {
  let detail = "";
  try {
    const body = await response.json();
    detail = body?.error?.message || "";
  } catch {
    detail = await response.text().catch(() => "");
  }
  throw new ModelError(`Gemini returned status ${response.status}.${detail ? ` ${String(detail).slice(0, 300)}` : ""}`, {
    statusCode: response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 401 : 502,
    code: response.status === 403 || response.status === 400 ? "invalid_api_key" : "provider_error",
    retryable: response.status === 429 || response.status >= 500,
  });
}

export async function complete(config, messages, options) {
  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload(messages, options)),
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) await failure(response);
  const body = await response.json();
  const content = textOf(body.candidates?.[0]);
  if (!content.trim()) throw new ModelError("Gemini returned an empty answer.");
  return { content, usage: body.usageMetadata || null, model: config.model };
}

export async function* stream(config, messages, options) {
  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload(messages, options)),
    signal: AbortSignal.timeout(config.timeoutMs * 4),
  });
  if (!response.ok) await failure(response);
  if (!response.body) throw new ModelError("Gemini returned an empty stream.");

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
          const chunk = textOf(parsed.candidates?.[0]);
          if (chunk) yield chunk;
        } catch {
          continue;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
