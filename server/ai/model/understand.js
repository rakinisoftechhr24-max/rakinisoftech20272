// Question understanding with the configured language model. The keyword
// classifier in ../classifier.js stays the baseline: this module only refines it
// when a model is connected, and returns null on any doubt so the caller keeps
// the deterministic answer.
import { chatComplete, configuredSync } from "./index.js";
import { SUBJECTS, LANGUAGES } from "../taxonomy.js";
import { INTENT_IDS } from "../classifier.js";

const SUBJECT_BY_ID = new Map(SUBJECTS.map((subject) => [subject.id, subject]));
const TOPICS_BY_SUBJECT = new Map(
  SUBJECTS.map((subject) => [subject.id, new Map(subject.topics.map((topic) => [topic.id, topic]))]),
);
const INTENTS = new Set(INTENT_IDS);
const LANGUAGES_BY_ID = new Map(LANGUAGES.map((language) => [language.id, language]));

// Stable marker in the system prompt. Tests and log greps can tell a routing
// request from an answering request without parsing the whole prompt.
export const PROMPT_MARKER = "RAKINI-ROUTE-JSON v1";

const ALLOWED_SHAPE = SUBJECTS
  .map((subject) => `${subject.id} (${subject.name}; topics: ${subject.topics.map((topic) => topic.id).join(", ")})`)
  .join("\n");

function systemPrompt({ level }) {
  return [
    PROMPT_MARKER,
    "You classify a student's question for a school tutoring system. Answer with one JSON object and nothing else.",
    "",
    '{"subject":"<id>","topic":"<id|null>","intent":"<id>","confidence":<0-1>,"language":"<id>","reason":"<8 words>"}',
    "",
    "Subjects and their topics:",
    ALLOWED_SHAPE,
    "",
    `Intents: ${INTENT_IDS.join(", ")}`,
    `Languages: ${LANGUAGES.map((language) => language.id).join(", ")}`,
    `Student level: ${level || "school"}`,
    "",
    "Rules:",
    '- Use "general" as the subject when the question is small talk or cannot be placed.',
    "- Use null for the topic when no listed topic fits.",
    '- confidence is your own certainty, 0 to 1; below 0.6 means you are guessing.',
    "- Never explain. Never add prose, markdown or code fences.",
  ].join("\n");
}

function jsonFrom(raw) {
  if (raw && typeof raw === "object") return raw;
  const text = String(raw || "").trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(body.slice(start, end + 1));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// Pure: turns whatever the model said into a routing record, or null when the
// answer cannot be trusted. Kept free of I/O so it can be tested directly.
export function validateUnderstanding(raw, { subjects = null } = {}) {
  const parsed = jsonFrom(raw);
  if (!parsed) return null;

  const subjectId = String(parsed.subject || "").trim().toLowerCase();
  const subject = SUBJECT_BY_ID.get(subjectId);
  if (!subject) return null;
  if (Array.isArray(subjects) && subjects.length && !subjects.includes(subjectId)) {
    return null;
  }

  const topics = TOPICS_BY_SUBJECT.get(subjectId);
  const topic = parsed.topic ? topics.get(String(parsed.topic).trim().toLowerCase()) || null : null;
  const intent = INTENTS.has(String(parsed.intent || "").trim().toLowerCase())
    ? String(parsed.intent).trim().toLowerCase()
    : null;
  const language = LANGUAGES_BY_ID.has(String(parsed.language || "").trim().toLowerCase())
    ? String(parsed.language).trim().toLowerCase()
    : null;

  const rawConfidence = Number(parsed.confidence);
  const confidence = Number.isFinite(rawConfidence) ? Math.min(1, Math.max(0, rawConfidence)) : 0.6;

  return {
    subject: subject.id,
    subjectName: subject.name,
    agent: subject.agent,
    topic: topic ? topic.id : null,
    topicName: topic ? topic.name : null,
    intent,
    confidence: Number(confidence.toFixed(2)),
    language,
    languageLabel: language ? LANGUAGES_BY_ID.get(language).label : null,
    reason: String(parsed.reason || "").slice(0, 160) || null,
    source: "model",
  };
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns null when no model is configured, when the model errs, or when its
// answer does not validate — every one of those keeps the keyword classification.
export async function understandQuestion(question, { level, subjects = null, timeoutMs = 8000 } = {}) {
  const text = String(question || "").trim();
  if (!text || !configuredSync()) return null;
  const ask = chatComplete(
    [
      { role: "system", content: systemPrompt({ level }) },
      { role: "user", content: text.slice(0, 2000) },
    ],
    { temperature: 0, maxTokens: 220 },
  )
    .then((result) => validateUnderstanding(result?.content, { subjects }))
    // A late provider failure must not surface as an unhandled rejection once the
    // race below has already given up on this request.
    .catch(() => null);
  try {
    return await withTimeout(ask, timeoutMs);
  } catch {
    return null;
  }
}

// Merges a validated model reading into a keyword classification. A fixed
// subject (the teacher the student picked) is never overridden here.
export function applyUnderstanding(classification, understood, { fixedSubject = null } = {}) {
  if (!understood) return classification;
  const next = {
    ...classification,
    understanding: {
      source: "model",
      subject: understood.subject,
      topic: understood.topic,
      confidence: understood.confidence,
      reason: understood.reason,
      model: true,
    },
  };
  if (understood.intent && !fixedSubject) next.intent = understood.intent;
  if (fixedSubject || understood.subject === "general") return next;

  const sameSubject = understood.subject === classification.subject;
  if (!sameSubject) {
    const subject = SUBJECT_BY_ID.get(understood.subject);
    const topic = understood.topic
      ? TOPICS_BY_SUBJECT.get(understood.subject).get(understood.topic)
      : subject.topics[0];
    return {
      ...next,
      subject: subject.id,
      subjectName: subject.name,
      agent: subject.agent,
      topic: topic ? topic.id : null,
      topicName: topic ? topic.name : null,
      confidence: understood.confidence,
      matched: true,
      modelRouted: true,
      alternatives: classification.alternatives || [],
    };
  }

  if (understood.topic && understood.topic !== classification.topic) {
    return {
      ...next,
      topic: understood.topic,
      topicName: understood.topicName,
      confidence: Math.max(classification.confidence || 0, understood.confidence),
      modelRouted: true,
    };
  }
  return {
    ...next,
    confidence: understood.confidence > (classification.confidence || 0)
      ? understood.confidence
      : classification.confidence,
  };
}
