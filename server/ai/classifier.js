import { LEVEL_CUES, SUBJECTS } from "./taxonomy.js";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "are", "was", "were", "for", "on", "with", "how",
  "what", "why", "when", "where", "which", "who", "do", "does", "did", "can", "could", "should", "would",
  "please", "explain", "help", "me", "my", "i", "we", "you", "it", "this", "that", "these", "those", "be",
  "from", "by", "as", "at", "if", "then", "than", "so", "such", "about", "into", "between", "give", "show",
]);

export function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Splitting on Unicode letters and digits, not on ASCII, so Telugu, Tamil, Kannada,
// Gujarati, Gurmukhi and Bengali documents tokenise instead of collapsing to nothing.
export function tokenize(text) {
  return normalize(text)
    .split(/[^\p{L}\p{M}\p{N}+#.\u200c\u200d]+/u)
    .map((token) => token.replace(/^\.+|\.+$/g, ""))
    .filter((token) => [...token].length > 1 && !STOPWORDS.has(token));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildIndex(text) {
  const tokens = tokenize(text);
  const index = new Set(tokens);
  for (const token of tokens) {
    if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) index.add(token.slice(0, -1));
  }
  return index;
}

function keywordHits(text, index, keyword) {
  const normalizedKeyword = normalize(keyword);
  if (!normalizedKeyword) return 0;
  if (normalizedKeyword.includes(" ") || /[^a-z0-9]/.test(normalizedKeyword)) {
    return text.includes(normalizedKeyword) ? 1 : 0;
  }
  return index.has(normalizedKeyword) ? 1 : 0;
}

// A topic's own id and name are vocabulary too: "explain differentiation" names the
// topic without using any of its curated keywords.
function topicVocabulary(topic) {
  return [...topic.keywords, topic.id.replace(/-/g, " "), ...tokenize(topic.name)];
}

function scoreKeywords(text, index, keywords) {
  let score = 0;
  for (const keyword of keywords) {
    const hits = keywordHits(text, index, keyword);
    if (hits) score += normalize(keyword).includes(" ") ? 3 : 1;
  }
  return score;
}

const MATH_SYMBOL = /[0-9]\s*[\^=+\-*/÷×]|[∫∑√π]|\b\d+x\b|\bx\s*\^/;

const INTENTS = [
  { id: "quiz", patterns: [/\bquiz\b/, /\btest me\b/, /\bpractice (questions|problems)\b/, /\bmcq/, /\bgive me questions\b/] },
  { id: "debug", patterns: [/\bdebug\b/, /\berror\b/, /\btraceback\b/, /\bnot working\b/, /\bwhy (does|is) my (code|program)\b/, /\bfix\b.*\b(code|error|program)\b/] },
  { id: "code", patterns: [/\bwrite (a )?(program|code|function|script)\b/, /\bimplement\b/, /\bcode (for|to)\b/, /\bsnippet\b/] },
  { id: "prove", patterns: [/\bprove\b/, /\bderive\b/, /\bshow that\b/, /\bjustify\b/, /\bproof\b/] },
  { id: "solve", patterns: [/\bsolve\b/, /\bcalculate\b/, /\bcompute\b/, /\bevaluate\b/, /\bdifferentiate\b/, /^integrate\b/, /\bderivative of\b/, /\bintegral of\b/, /\bfind (the )?(value|roots?|derivative|integral|limit)\b/, /\bwhat is the value\b/] },
  { id: "translate", patterns: [/\btranslate\b/, /\bhow do you say\b/, /\bin (marathi|hindi|sanskrit|french|german|spanish|arabic|chinese|japanese)\b/] },
  { id: "summarize", patterns: [/\bsummar(y|ise|ize)\b/, /\bkey points\b/, /\bmain idea\b/] },
  { id: "plan", patterns: [/\bstudy plan\b/, /\broadmap\b/, /\bschedule\b/, /\bhow (do|should) i (prepare|study)\b/] },
  { id: "compare", patterns: [/\bdifference between\b/, /\bcompare\b/, /\bversus\b/, /\bvs\.?\b/] },
  { id: "explain", patterns: [/\bexplain\b/, /\bwhat is\b/, /\bwhat are\b/, /\bwhy\b/, /\bhow does\b/, /\bhow do\b/, /\bdefine\b/, /\bmeaning of\b/] },
];

export const INTENT_IDS = INTENTS.map((intent) => intent.id);

const LANGUAGE_CUES = [
  { id: "mr", pattern: /\b(marathi|मराठी)\b/ },
  { id: "hi", pattern: /\b(hindi|हिंदी|हिन्दी)\b/ },
  { id: "sa", pattern: /\bsanskrit\b/ },
  { id: "fr", pattern: /\bfrench\b/ },
  { id: "de", pattern: /\bgerman\b/ },
  { id: "es", pattern: /\bspanish\b/ },
  { id: "ar", pattern: /\barabic\b/ },
  { id: "zh", pattern: /\bchinese|mandarin\b/ },
  { id: "ja", pattern: /\bjapanese\b/ },
];

export function detectIntent(question) {
  const text = normalize(question);
  for (const intent of INTENTS) {
    if (intent.patterns.some((pattern) => pattern.test(text))) return intent.id;
  }
  return "explain";
}

export function detectLevel(question, fallback = "school") {
  if (/research paper|systematic review|meta-analysis|thesis|dissertation/.test(normalize(question))) return "postgraduate";
  for (const cue of LEVEL_CUES) {
    if (cue.patterns.some((pattern) => pattern.test(question))) return cue.level;
  }
  const explicit = ["beginner", "advanced", "intermediate"];
  const text = normalize(question);
  if (text.includes("advanced")) return "undergraduate";
  if (text.includes("beginner")) return "school";
  if (explicit.some((word) => text.includes(word))) return "senior-school";
  return fallback;
}

export function detectLanguage(question, fallback = "en") {
  const text = normalize(question);
  for (const cue of LANGUAGE_CUES) {
    if (cue.pattern.test(text)) return cue.id;
  }
  if (/[\u0900-\u097f]/.test(question)) return "hi";
  return fallback;
}

function subjectScores(question) {
  // "class 10" is a school grade, not an object-oriented class.
  const text = normalize(question).replace(/\bclass\s+(\d{1,2}|vi{0,3}|ix|xi{0,2}|x)\b/g, "grade $1");
  const index = buildIndex(text);
  const scores = SUBJECTS.map((subject) => {
    // Topic vocabulary is more specific than subject vocabulary, so it also
    // counts when deciding which subject owns the question.
    const topicScore = subject.topics.reduce((best, topic) => Math.max(best, scoreKeywords(text, index, topicVocabulary(topic))), 0);
    let score = scoreKeywords(text, index, subject.keywords) + topicScore;
    const looksChemical = /[A-Z][a-z]?\d/.test(question) && /->|→|\+/.test(question);
    if (subject.id === "mathematics" && MATH_SYMBOL.test(question) && !looksChemical) score += 2;
    if (subject.id === "programming" && /```|;\s*$|\bdef\b|\bconsole\.log\b|\bprintf\b|\bmain\s*\(/m.test(question)) score += 2;
    if (subject.id === "chemistry" && looksChemical) score += 3;
    return { subject, score };
  });
  return scores.sort((a, b) => b.score - a.score);
}

function bestTopic(subject, question) {
  const text = normalize(question);
  const index = buildIndex(text);
  let best = null;
  for (const topic of subject.topics) {
    const score = scoreKeywords(text, index, topicVocabulary(topic));
    if (score > 0 && (!best || score > best.score)) best = { topic, score };
  }
  return best ? best.topic : null;
}

// Symbolic questions usually arrive as bare equations ("2x^2 - 7x + 3 = 0"),
// which carry no topic words, so fall back to the shape of the expression.
function shapeTopic(subject, question) {
  const text = normalize(question);
  const pick = (id) => subject.topics.find((topic) => topic.id === id) || null;
  if (subject.id === "mathematics") {
    if (/deriv|differenti/.test(text)) return pick("differentiation");
    if (/integr|antideriv/.test(text)) return pick("integration");
    if (/matrix|determinant|eigen/.test(text)) return pick("matrices");
    if (/probab|dice|coin|cards?\b/.test(text)) return pick("probability");
    if (/[0-9)]\s*=\s*[0-9a-z(]/.test(text)) return pick("algebra");
  }
  return subject.topics[0] || null;
}

const SUBJECT_BY_ID = new Map(SUBJECTS.map((subject) => [subject.id, subject]));

// Once the student has picked a teacher, the subject is not up for debate: only
// the topic needs classifying. Without this a maths question asked of the physics
// teacher would quietly be re-routed to mathematics.
export function classifyWithinSubject(question, subjectId, { level, language } = {}) {
  const subject = SUBJECT_BY_ID.get(subjectId);
  if (!subject) return classify(question, { level, language });
  const base = classify(question, { level, language });
  const natural = base.subject === subject.id;
  const topic = bestTopic(subject, question) || (natural ? shapeTopic(subject, question) : null);
  return {
    ...base,
    subject: subject.id,
    subjectName: subject.name,
    agent: subject.agent,
    topic: topic ? topic.id : null,
    topicName: topic ? topic.name : null,
    confidence: natural ? base.confidence : Math.max(0.55, Number((base.confidence * 0.85).toFixed(2))),
    scopedTo: subject.id,
    crossSubject: !natural,
    alternatives: (base.alternatives || []).filter((entry) => entry.subject !== subject.id),
  };
}

export function classify(question, { level, language } = {}) {
  const scored = subjectScores(question);
  const [first, second] = scored;
  const total = scored.reduce((sum, entry) => sum + entry.score, 0);

  const routed = total > 0;
  const subject = routed ? first.subject : SUBJECTS.find((entry) => entry.id === "general");
  const topic = routed ? (bestTopic(subject, question) || shapeTopic(subject, question)) : subject.topics[0];
  const confidence = routed
    ? Math.min(0.95, 0.35 + (first.score / Math.max(total, 1)) * 0.6)
    : 0.2;

  return {
    intent: detectIntent(question),
    subject: subject.id,
    subjectName: subject.name,
    agent: subject.agent,
    topic: topic ? topic.id : null,
    topicName: topic ? topic.name : null,
    level: detectLevel(question, level || "school"),
    language: detectLanguage(question, language || "en"),
    confidence: Number(confidence.toFixed(2)),
    matched: routed,
    alternatives: scored
      .filter((entry) => entry.score > 0 && entry.subject.id !== subject.id)
      .slice(0, 3)
      .map((entry) => ({ subject: entry.subject.id, name: entry.subject.name, score: entry.score })),
  };
}
