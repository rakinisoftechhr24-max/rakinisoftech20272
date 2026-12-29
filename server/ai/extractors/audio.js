import { aiConfig, llmConfigured } from "../config.js";

// Audio needs a speech model. When one is configured we use the provider's
// transcription endpoint; otherwise the request is refused with a clear message
// rather than pretending the audio was understood.
export function audioTranscriptionAvailable() {
  return llmConfigured() && Boolean(aiConfig.transcriptionModel);
}

export async function transcribeAudio(buffer, { filename = "audio.webm", mimeType = "audio/webm", language } = {}) {
  if (!audioTranscriptionAvailable()) {
    const error = new Error("Audio transcription needs a configured model. Set AI_PROVIDER and AI_API_KEY, or use the microphone in the workspace (browser speech recognition).");
    error.statusCode = 501;
    throw error;
  }
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), filename);
  form.append("model", aiConfig.transcriptionModel);
  if (language) form.append("language", language);

  const response = await fetch(`${aiConfig.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${aiConfig.apiKey}` },
    body: form,
    signal: AbortSignal.timeout(aiConfig.timeoutMs),
  });
  if (!response.ok) {
    const error = new Error(`The transcription service returned status ${response.status}.`);
    error.statusCode = response.status === 429 ? 429 : 502;
    throw error;
  }
  const payload = await response.json();
  const text = String(payload.text || "").trim();
  if (!text) {
    const error = new Error("The transcription service returned no text.");
    error.statusCode = 502;
    throw error;
  }
  return { text, duration: payload.duration || null };
}
