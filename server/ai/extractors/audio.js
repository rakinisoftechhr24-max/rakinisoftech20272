import { transcribeAudio as transcribe, transcriptionAvailable } from "../model/index.js";

// Audio needs a provider with a transcription model. When none is configured the
// request is refused with a clear message rather than pretending the audio was
// understood; the browser's own speech recognition still works client-side.
export function audioTranscriptionAvailable() {
  return transcriptionAvailable();
}

export async function transcribeAudio(buffer, options = {}) {
  if (!await transcriptionAvailable()) {
    const error = new Error("Audio transcription needs a model with a speech-to-text endpoint (OpenAI or Groq). Use the microphone button, which listens in the browser.");
    error.statusCode = 501;
    throw error;
  }
  const result = await transcribe(buffer, options);
  return { text: result.text, duration: result.duration };
}
