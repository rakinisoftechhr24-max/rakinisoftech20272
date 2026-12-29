import { llmConfigured, providerSummary } from "./model/index.js";

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// Limits, uploads and quotas stay environment-driven. Which model answers, and
// with which key, is resolved by ./model/ because an administrator can change it
// from the workspace at runtime.
export const aiConfig = {
  temperature: number(process.env.AI_TEMPERATURE, 0.3),
  maxTokens: number(process.env.AI_MAX_TOKENS, 1400),
  timeoutMs: number(process.env.AI_TIMEOUT_MS, 45000),
  mathTimeoutMs: number(process.env.AI_MATH_TIMEOUT_MS, 12000),
  maxQuestionChars: number(process.env.AI_MAX_QUESTION_CHARS, 6000),
  rateLimit: number(process.env.AI_RATE_LIMIT, 40),
  rateWindowMs: number(process.env.AI_RATE_WINDOW_MS, 60000),
  userRateLimit: number(process.env.AI_USER_RATE_LIMIT, 240),
  transcriptionModel: process.env.AI_TRANSCRIPTION_MODEL || "",
  maxUploadMb: {
    pdf: number(process.env.AI_MAX_PDF_MB, 5),
    docx: number(process.env.AI_MAX_OFFICE_MB, 5),
    pptx: number(process.env.AI_MAX_OFFICE_MB, 5),
    image: number(process.env.AI_MAX_IMAGE_MB, 5),
    audio: number(process.env.AI_MAX_AUDIO_MB, 15),
  },
};

export { llmConfigured, providerSummary };
