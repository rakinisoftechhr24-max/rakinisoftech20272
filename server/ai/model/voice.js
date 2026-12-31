// Neural speech for the teaching languages. Every clip is generated and labelled as
// synthetic: Rakini never presents a model voice as a human recording.
//
// The chain is configurable (VOICE_PROVIDER) and degrades in a fixed order, so a
// school without a cloud key still gets the key-free neural voices, and a student
// whose browser has the language installed still hears something when the server
// has no voice for that language at all.
import { execFile } from "node:child_process";
import { createSign } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { voiceProviderInfo } from "./registry.js";
import { ModelError } from "./chatapi.js";

const run = promisify(execFile);

// Female and male voice per language. A teacher keeps the same gender across
// languages so their identity survives a language switch.
export const VOICES = {
  edge: {
    en: { f: "en-IN-NeerjaNeural", m: "en-IN-PrabhatNeural", expressive: "en-IN-NeerjaExpressiveNeural" },
    hi: { f: "hi-IN-SwaraNeural", m: "hi-IN-MadhurNeural" },
    mr: { f: "mr-IN-AarohiNeural", m: "mr-IN-ManoharNeural" },
    te: { f: "te-IN-ShrutiNeural", m: "te-IN-MohanNeural" },
    ta: { f: "ta-IN-PallaviNeural", m: "ta-IN-ValluvarNeural" },
    kn: { f: "kn-IN-SapnaNeural", m: "kn-IN-GaganNeural" },
    gu: { f: "gu-IN-DhwaniNeural", m: "gu-IN-NiranjanNeural" },
    bn: { f: "bn-IN-TanishaaNeural", m: "bn-IN-BashkarNeural" },
    pa: null,
  },
  gemini: {
    en: { f: "Kore", m: "Puck" },
    hi: { f: "Kore", m: "Puck" },
    mr: { f: "Leda", m: "Orus" },
    te: { f: "Aoede", m: "Charon" },
    ta: { f: "Zephyr", m: "Fenrir" },
    kn: { f: "Kore", m: "Puck" },
    gu: { f: "Leda", m: "Orus" },
    bn: { f: "Aoede", m: "Charon" },
    pa: null,
  },
  openai: {
    en: { f: "coral", m: "onyx" },
    hi: { f: "coral", m: "onyx" },
    mr: { f: "coral", m: "onyx" },
    te: { f: "coral", m: "onyx" },
    ta: { f: "coral", m: "onyx" },
    kn: { f: "coral", m: "onyx" },
    gu: { f: "coral", m: "onyx" },
    bn: { f: "coral", m: "onyx" },
    pa: { f: "coral", m: "onyx" },
  },
  google: {
    en: { f: "en-IN-Chirp3-HD-Aoede", m: "en-IN-Chirp3-HD-Charon" },
    hi: { f: "hi-IN-Chirp3-HD-Aoede", m: "hi-IN-Chirp3-HD-Charon" },
    mr: { f: "mr-IN-Chirp3-HD-Aoede", m: "mr-IN-Chirp3-HD-Charon" },
    te: { f: "te-IN-Chirp3-HD-Aoede", m: "te-IN-Chirp3-HD-Charon" },
    ta: { f: "ta-IN-Chirp3-HD-Aoede", m: "ta-IN-Chirp3-HD-Charon" },
    kn: { f: "kn-IN-Chirp3-HD-Aoede", m: "kn-IN-Chirp3-HD-Charon" },
    gu: { f: "gu-IN-Chirp3-HD-Aoede", m: "gu-IN-Chirp3-HD-Charon" },
    bn: { f: "bn-IN-Chirp3-HD-Aoede", m: "bn-IN-Chirp3-HD-Charon" },
    pa: { f: "pa-IN-Chirp3-HD-Aoede", m: "pa-IN-Chirp3-HD-Charon" },
  },
  elevenlabs: {
    en: { f: "default", m: "default" },
    hi: { f: "default", m: "default" },
    mr: { f: "default", m: "default" },
    te: { f: "default", m: "default" },
    ta: { f: "default", m: "default" },
    kn: { f: "default", m: "default" },
    gu: { f: "default", m: "default" },
    bn: { f: "default", m: "default" },
    pa: { f: "default", m: "default" },
  },
};

// Each teacher gets a gender, a pace and a pitch nudge, which is what makes the
// voice recognisably theirs when the student switches subject.
export const TEACHER_VOICE = {
  mathematics: { gender: "f", rate: "+0%", pitch: "+0Hz", style: "clear and precise, like a maths lecturer at the board" },
  physics: { gender: "m", rate: "+2%", pitch: "-2Hz", style: "measured and curious, like a lab demonstrator" },
  chemistry: { gender: "f", rate: "+0%", pitch: "+2Hz", style: "warm and methodical, naming each reagent" },
  biology: { gender: "f", rate: "-2%", pitch: "+1Hz", style: "storytelling and vivid, describing processes in order" },
  "computer-science": { gender: "m", rate: "+3%", pitch: "+0Hz", style: "brisk and structured, reading code accurately" },
  programming: { gender: "m", rate: "+3%", pitch: "-1Hz", style: "practical and calm, naming each symbol in code" },
  engineering: { gender: "m", rate: "+0%", pitch: "-3Hz", style: "steady and pragmatic, with numbers and units" },
  languages: { gender: "f", rate: "-3%", pitch: "+2Hz", style: "expressive and slow, modelling pronunciation" },
  commerce: { gender: "m", rate: "+1%", pitch: "-1Hz", style: "businesslike, emphasising figures and rules" },
  humanities: { gender: "m", rate: "-2%", pitch: "+0Hz", style: "reflective and narrative, like a history lecture" },
  research: { gender: "f", rate: "-4%", pitch: "+0Hz", style: "careful and academic, pausing at each claim" },
  general: { gender: "f", rate: "+2%", pitch: "+3Hz", style: "encouraging and upbeat, like a study coach" },
};

export function voiceFor(provider, language, agentId) {
  const table = VOICES[provider];
  if (!table) return null;
  const entry = table[String(language || "en").toLowerCase()];
  if (!entry) return null;
  const profile = TEACHER_VOICE[agentId] || TEACHER_VOICE.general;
  const voice = profile.gender === "m" ? entry.m : (entry.expressive && agentId === "languages" ? entry.expressive : entry.f);
  return { voice: voice || entry.f, gender: profile.gender, rate: profile.rate, pitch: profile.pitch, style: profile.style };
}

function keyFor(provider) {
  const info = voiceProviderInfo(provider);
  if (!info) return "";
  const names = [info.keyEnv, ...(info.keyEnvAliases || [])].filter(Boolean);
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return "";
}

export function speechProviderStatus() {
  const order = (process.env.VOICE_PROVIDER || "edge,openai,gemini,google,elevenlabs")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return order.map((id) => {
    const info = voiceProviderInfo(id);
    if (!info) return null;
    const configured = !info.needsKey || Boolean(keyFor(id)) || (id === "edge" && edgeAvailable());
    return {
      id,
      label: info.label,
      configured,
      needsKey: info.needsKey,
      note: info.note,
      keyUrl: info.keyUrl,
      languages: Object.entries(VOICES[id] || {}).filter(([, value]) => value).map(([code]) => code),
    };
  }).filter(Boolean);
}

let edgeChecked = null;

export function edgeAvailable() {
  return edgeChecked === true;
}

// The key-free neural voices come from the edge-tts package. It is probed once, and
// a machine without it simply reports the provider as unavailable.
export async function probeEdge() {
  if (edgeChecked !== null) return edgeChecked;
  try {
    await run("python3", ["-m", "edge_tts", "--version"], { timeout: 15000 });
    edgeChecked = true;
  } catch {
    edgeChecked = false;
  }
  return edgeChecked;
}

// A speed override is expressed as an edge-tts percentage, which is what the CLI
// expects: 1.0 is normal pace, 0.8 is "-20%".
function rateFromSpeed(speed) {
  if (!Number.isFinite(speed) || speed <= 0) return null;
  const percent = Math.round((speed - 1) * 100);
  return `${percent >= 0 ? "+" : ""}${percent}%`;
}

async function edgeSpeech({ text, language, agentId, speed }) {
  const found = voiceFor("edge", language, agentId);
  if (!found) {
    throw new ModelError(`Microsoft's neural voices do not cover ${language} yet.`, {
      statusCode: 501,
      code: "voice_language_unavailable",
    });
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), "rakini-tts-"));
  const source = path.join(dir, "text.txt");
  const target = path.join(dir, "speech.mp3");
  try {
    await writeFile(source, text, "utf8");
    await run("python3", [
      "-m", "edge_tts",
      "--voice", found.voice,
      // A negative value such as "-25%" looks like a flag to the CLI, so the
      // option is passed in the "--option=value" form.
      `--rate=${rateFromSpeed(speed) || found.rate}`,
      `--pitch=${found.pitch}`,
      "--file", source,
      "--write-media", target,
    ], { timeout: 60000 });
    const audio = await readFile(target);
    if (audio.byteLength < 1200) throw new ModelError("The voice service returned no audio.", { statusCode: 502 });
    return { audio: audio.toString("base64"), mime: "audio/mpeg", voice: found.voice, rate: rateFromSpeed(speed) || found.rate };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function openaiSpeech({ text, language, agentId, config, speed }) {
  const key = keyFor("openai");
  const found = voiceFor("openai", language, agentId);
  if (!found) throw new ModelError(`OpenAI speech does not cover ${language}.`, { statusCode: 501, code: "voice_language_unavailable" });
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts",
      voice: found.voice,
      input: text,
      instructions: `Speak as a patient school teacher: ${found.style}. Clear articulation, natural pauses at punctuation.`,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(Math.max(30000, config?.timeoutMs || 45000)),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ModelError(`OpenAI speech returned status ${response.status}. ${detail.slice(0, 200)}`, {
      statusCode: response.status === 401 ? 401 : 502,
      code: response.status === 401 ? "invalid_api_key" : "provider_error",
    });
  }
  const audio = Buffer.from(await response.arrayBuffer());
  return { audio: audio.toString("base64"), mime: "audio/mpeg", voice: found.voice };
}

function wavFromPcm(pcm, { sampleRate = 24000, channels = 1, bits = 16 } = {}) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bits) / 8;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE((channels * bits) / 8, 32);
  header.writeUInt16LE(bits, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function geminiSpeech({ text, language, agentId, config }) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const found = voiceFor("gemini", language, agentId);
  if (!found) throw new ModelError(`Gemini speech does not cover ${language}.`, { statusCode: 501, code: "voice_language_unavailable" });
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `Read this teaching answer aloud: ${text}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: found.voice } } },
      },
    }),
    signal: AbortSignal.timeout(Math.max(30000, config?.timeoutMs || 45000)),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ModelError(`Gemini speech returned status ${response.status}. ${detail.slice(0, 200)}`, {
      statusCode: response.status === 400 || response.status === 403 ? 401 : 502,
    });
  }
  const body = await response.json();
  const part = body.candidates?.[0]?.content?.parts?.find((item) => item.inlineData);
  if (!part?.inlineData?.data) throw new ModelError("Gemini speech returned no audio.");
  const wav = wavFromPcm(Buffer.from(part.inlineData.data, "base64"));
  return { audio: wav.toString("base64"), mime: "audio/wav", voice: found.voice };
}

let googleToken = { value: "", expiresAt: 0 };

// Service-account auth for Google Cloud Text-to-Speech: a signed JWT is exchanged
// for an access token, and the token is reused until a minute before it expires.
async function googleAccessToken() {
  if (googleToken.value && Date.now() < googleToken.expiresAt) return googleToken.value;
  const raw = process.env.GOOGLE_TTS_SERVICE_ACCOUNT || "";
  if (!raw.trim()) return "";
  let account;
  try {
    account = JSON.parse(raw);
  } catch {
    return "";
  }
  const now = Math.floor(Date.now() / 1000);
  const claim = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: account.token_uri || "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claim)}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key, "base64url");
  const assertion = `${unsigned}.${signature}`;
  const response = await fetch(claim.aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new ModelError("The Google service account could not be authenticated.", { statusCode: 502 });
  const body = await response.json();
  googleToken = { value: body.access_token, expiresAt: Date.now() + Math.max(60, (body.expires_in || 3600) - 60) * 1000 };
  return googleToken.value;
}

async function googleSpeech({ text, language, agentId }) {
  const token = await googleAccessToken();
  if (!token) throw new ModelError("Google Cloud Text-to-Speech needs GOOGLE_TTS_SERVICE_ACCOUNT.", { statusCode: 503, code: "provider_not_configured" });
  const found = voiceFor("google", language, agentId);
  if (!found) throw new ModelError(`Google Cloud speech does not cover ${language}.`, { statusCode: 501, code: "voice_language_unavailable" });
  const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: `${String(language).toLowerCase()}-IN`, name: found.voice },
      audioConfig: { audioEncoding: "MP3", speakingRate: 1.0, pitch: 0 },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ModelError(`Google Cloud speech returned status ${response.status}. ${detail.slice(0, 200)}`, { statusCode: 502 });
  }
  const body = await response.json();
  if (!body.audioContent) throw new ModelError("Google Cloud speech returned no audio.");
  return { audio: body.audioContent, mime: "audio/mpeg", voice: found.voice };
}

async function elevenSpeech({ text, language, agentId }) {
  const key = keyFor("elevenlabs");
  const found = voiceFor("elevenlabs", language, agentId);
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": key },
    body: JSON.stringify({
      text,
      model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
      voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.4, use_speaker_boost: true },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ModelError(`ElevenLabs returned status ${response.status}. ${detail.slice(0, 200)}`, {
      statusCode: response.status === 401 ? 401 : 502,
    });
  }
  const audio = Buffer.from(await response.arrayBuffer());
  return { audio: audio.toString("base64"), mime: "audio/mpeg", voice: found?.voice || "default" };
}

const SYNTHESISERS = {
  edge: edgeSpeech,
  openai: openaiSpeech,
  gemini: geminiSpeech,
  google: googleSpeech,
  elevenlabs: elevenSpeech,
};

export function speechOrder() {
  return (process.env.VOICE_PROVIDER || "edge,openai,gemini,google,elevenlabs")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => SYNTHESISERS[entry] || entry === "browser");
}

const SPOKEN_MATH = [
  [/\\sqrt\{([^{}]+)\}/g, "root $1"],
  [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 over $2"],
  [/\\times|\\cdot/g, " times "],
  [/\\div/g, " divided by "],
  [/\\pm/g, " plus or minus "],
  [/\\leq?|≤/g, " is less than or equal to "],
  [/\\geq?|≥/g, " is greater than or equal to "],
  [/\\neq|≠/g, " is not equal to "],
  [/\\approx/g, " is approximately "],
  [/\\pi/g, " pi "],
  [/\\theta/g, " theta "],
  [/\\alpha/g, " alpha "],
  [/\\beta/g, " beta "],
  [/\\int/g, " integral of "],
  [/\\sum/g, " sum of "],
  [/\\infty/g, " infinity "],
  [/\^\{?2\}?/g, " squared "],
  [/\^\{?3\}?/g, " cubed "],
  [/\^\{?([^{}]+)\}?/g, " to the power $1 "],
  [/_\{?([^{}]+)\}?/g, " sub $1 "],
  [/=/g, " equals "],
  [/\+/g, " plus "],
  [/\*/g, " times "],
];

// LaTeX read literally sounds like noise, so the symbols a lesson actually uses are
// turned into words before they reach the voice. Code is left as identifiers.
export function speakableMath(text) {
  let value = String(text || "");
  value = value.replace(/\$\$([\s\S]*?)\$\$/g, " $1 ").replace(/\$([^$]+)\$/g, " $1 ");
  for (const [pattern, replacement] of SPOKEN_MATH) value = value.replace(pattern, replacement);
  return value.replace(/\\[a-zA-Z]+/g, " ").replace(/[{}]/g, " ");
}

// TTS text is trimmed at a sentence boundary: a three-thousand-word answer read
// aloud helps nobody, and every provider bills by the character.
export function speechText(text, limit = 900) {
  const clean = speakableMath(String(text || "")
    .replace(/```[\s\S]*?```/g, " code block. ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*#_>`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim());
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "), cut.lastIndexOf("।"));
  return (stop > limit * 0.5 ? cut.slice(0, stop + 1) : cut).trim();
}

// Returns the audio plus which provider spoke, so the UI can label it truthfully.
export async function synthesise({ text, language = "en", agentId = "general", config, speed }) {
  const pace = Number.isFinite(Number(speed)) && Number(speed) > 0 ? Math.min(2, Math.max(0.5, Number(speed))) : null;
  const spoken = speechText(text);
  if (!spoken) throw new ModelError("There is nothing to read aloud yet.", { statusCode: 400 });
  await probeEdge();
  const attempts = [];
  for (const provider of speechOrder()) {
    if (provider === "browser") continue;
    if (provider === "edge" && !edgeAvailable()) {
      attempts.push({ provider, error: "edge-tts is not installed on the server" });
      continue;
    }
    if (provider !== "edge" && !keyFor(provider) && !(provider === "google" && process.env.GOOGLE_TTS_SERVICE_ACCOUNT)) {
      attempts.push({ provider, error: "no key configured" });
      continue;
    }
    try {
      const result = await SYNTHESISERS[provider]({ text: spoken, language, agentId, config, speed: pace });
      return {
        ...result,
        provider,
        providerLabel: voiceProviderInfo(provider)?.label || provider,
        language,
        synthetic: true,
        spoken: spoken.length,
        attempts,
      };
    } catch (error) {
      attempts.push({ provider, error: error.message });
      if (error.code === "invalid_api_key") continue;
    }
  }
  const error = new ModelError("No neural voice is available for this language right now, so the browser voice will be used.", {
    statusCode: 503,
    code: "no_voice_provider",
  });
  error.attempts = attempts;
  error.fallback = "browser";
  throw error;
}

// Coverage is reported per language with the key-free option flagged, so the client
// can tell a teacher whether a language will be spoken by the server or by the
// device. Punjabi has no key-free server voice, which is stated rather than hidden.
export function voiceCoverage() {
  const languages = ["en", "mr", "hi", "te", "ta", "kn", "gu", "pa", "bn"];
  const coverage = {};
  for (const language of languages) {
    const providers = Object.entries(VOICES)
      .map(([provider, table]) => ({ provider, voice: table[language] ? (table[language].f || null) : null }))
      .filter((entry) => entry.voice);
    coverage[language] = {
      providers,
      keyFree: providers.some((entry) => entry.provider === "edge"),
      browserFallback: !providers.some((entry) => entry.provider === "edge"),
    };
  }
  return coverage;
}
