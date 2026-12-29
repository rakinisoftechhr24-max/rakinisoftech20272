// One table describes every model host Rakini AI can talk to: the wire protocol it
// speaks, where its key lives, and which models and voices it offers. Adding a
// provider means adding a row here plus an adapter when the protocol is new.
export const PROVIDERS = [
  {
    id: "openai",
    label: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyEnv: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
    models: ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1", "gpt-4o"],
    defaultModel: "gpt-4.1-mini",
    embeddings: "text-embedding-3-small",
    transcription: "whisper-1",
    tts: { protocol: "openai", model: "gpt-4o-mini-tts", format: "mp3" },
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    keyEnv: "ANTHROPIC_API_KEY",
    keyUrl: "https://console.anthropic.com/settings/keys",
    models: ["claude-sonnet-4-5", "claude-haiku-4-5", "claude-3-7-sonnet-latest"],
    defaultModel: "claude-sonnet-4-5",
    embeddings: null,
    transcription: null,
    tts: null,
  },
  {
    id: "gemini",
    label: "Google Gemini",
    protocol: "google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    keyEnv: "GEMINI_API_KEY",
    keyEnvAliases: ["GOOGLE_API_KEY"],
    keyUrl: "https://aistudio.google.com/apikey",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    defaultModel: "gemini-2.5-flash",
    embeddings: "text-embedding-004",
    transcription: null,
    tts: { protocol: "gemini", model: "gemini-2.5-flash-preview-tts", format: "wav" },
  },
  {
    id: "groq",
    label: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    keyEnv: "GROQ_API_KEY",
    keyUrl: "https://console.groq.com/keys",
    models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    defaultModel: "llama-3.3-70b-versatile",
    embeddings: null,
    transcription: "whisper-large-v3",
    tts: null,
  },
  {
    id: "mistral",
    label: "Mistral",
    protocol: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    keyEnv: "MISTRAL_API_KEY",
    keyUrl: "https://console.mistral.ai/api-keys",
    models: ["mistral-large-latest", "mistral-small-latest"],
    defaultModel: "mistral-large-latest",
    embeddings: "mistral-embed",
    transcription: null,
    tts: null,
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    keyUrl: "https://openrouter.ai/keys",
    models: ["openai/gpt-4.1-mini", "anthropic/claude-sonnet-4.5", "google/gemini-2.5-flash"],
    defaultModel: "openai/gpt-4.1-mini",
    embeddings: null,
    transcription: null,
    tts: null,
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    protocol: "openai",
    baseUrl: "http://localhost:11434/v1",
    keyEnv: null,
    keyUrl: "https://ollama.com/download",
    models: ["llama3.1", "qwen2.5", "gemma3"],
    defaultModel: "llama3.1",
    embeddings: null,
    transcription: null,
    tts: null,
  },
  {
    id: "custom",
    label: "Custom OpenAI-compatible",
    protocol: "openai",
    baseUrl: "",
    keyEnv: "AI_API_KEY",
    keyUrl: "",
    models: [],
    defaultModel: "",
    embeddings: null,
    transcription: null,
    tts: null,
  },
];

export const PROVIDER_IDS = PROVIDERS.map((provider) => provider.id);

const BY_ID = new Map(PROVIDERS.map((provider) => [provider.id, provider]));

export function providerInfo(id) {
  return BY_ID.get(String(id || "").toLowerCase()) || null;
}

// Speech providers are separate from chat providers: a school may run Claude for
// reasoning and Microsoft's neural voices for audio.
export const VOICE_PROVIDERS = [
  {
    id: "edge",
    label: "Microsoft neural voices (Edge)",
    keyEnv: null,
    keyUrl: "https://github.com/rany2/edge-tts",
    needsKey: false,
    note: "No key needed. Same neural voice family as the Edge browser's read-aloud.",
  },
  {
    id: "openai",
    label: "OpenAI speech",
    keyEnv: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
    needsKey: true,
    note: "Natural multilingual voices; strongest for English and European languages.",
  },
  {
    id: "gemini",
    label: "Google Gemini speech",
    keyEnv: "GEMINI_API_KEY",
    keyEnvAliases: ["GOOGLE_API_KEY"],
    keyUrl: "https://aistudio.google.com/apikey",
    needsKey: true,
    note: "Preview speech model with Indic support.",
  },
  {
    id: "google",
    label: "Google Cloud Text-to-Speech",
    keyEnv: "GOOGLE_TTS_SERVICE_ACCOUNT",
    keyUrl: "https://console.cloud.google.com/apis/credentials",
    needsKey: true,
    note: "Service-account JSON. Covers all nine teaching languages, Punjabi included.",
  },
  {
    id: "elevenlabs",
    label: "ElevenLabs",
    keyEnv: "ELEVENLABS_API_KEY",
    keyUrl: "https://elevenlabs.io/app/settings/api-keys",
    needsKey: true,
    note: "Expressive multilingual voices; supports per-teacher voice profiles.",
  },
  {
    id: "browser",
    label: "Browser speech (student's device)",
    keyEnv: null,
    keyUrl: "",
    needsKey: false,
    note: "Last resort. Quality depends on the device and may sound robotic.",
  },
];

const VOICE_BY_ID = new Map(VOICE_PROVIDERS.map((provider) => [provider.id, provider]));

export function voiceProviderInfo(id) {
  return VOICE_BY_ID.get(String(id || "").toLowerCase()) || null;
}
