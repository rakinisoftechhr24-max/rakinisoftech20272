// Adaptive teaching rules. They are deterministic on purpose: the same profile and
// the same question must always produce the same depth and pacing, so a teacher can
// explain why the tutor answered the way it did.
import { LEVELS } from "./taxonomy.js";
import { LANG_IDS, isLang } from "./lang/catalog.js";

const LEVEL_IDS = new Set(LEVELS.map((level) => level.id));

const LEVELS_BY_AGE = [
  { maxAge: 10, level: "school" },
  { maxAge: 15, level: "school" },
  { maxAge: 18, level: "senior-school" },
  { maxAge: 22, level: "undergraduate" },
  { maxAge: 200, level: "professional" },
];

export const ACCOMMODATIONS = {
  adhd: "Keep paragraphs to two or three sentences and put the next action on its own line.",
  dyslexia: "Use short sentences, avoid nested clauses, and spell symbols out in words.",
  esl: "Define every technical term in plain words the first time it appears.",
  low_vision: "Describe every diagram in words as well as showing it.",
};

export const ACCOMMODATION_IDS = Object.keys(ACCOMMODATIONS);

const PROFICIENCY = ["beginner", "school", "comfortable", "fluent"];

export function defaultProfile() {
  return {
    level: "school",
    language: "en",
    preferredLanguage: "en",
    voiceLanguage: "en",
    languageProficiency: "comfortable",
    languagePreferences: { keepEnglishTerms: true, script: "native", pace: "normal" },
    goals: "",
    age: null,
    grade: "",
    curriculum: "",
    subjects: [],
    teachers: [],
    weakTopics: [],
    strongTopics: [],
    accommodations: [],
    examDate: null,
    createdAt: new Date().toISOString(),
  };
}

export function levelFromAge(age) {
  const band = LEVELS_BY_AGE.find((entry) => age <= entry.maxAge);
  return band ? band.level : "school";
}

function cleanString(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function cleanList(value, limit, itemLimit) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim().slice(0, itemLimit))
    .filter(Boolean))].slice(0, limit);
}

// Patch validation is deliberately strict: unknown fields are dropped and numbers
// are clamped, so a malformed profile cannot reach the prompt builder.
export function sanitizeProfilePatch(patch, current = defaultProfile()) {
  const next = { ...defaultProfile(), ...current };
  if (!patch || typeof patch !== "object") return next;

  if (LEVEL_IDS.has(patch.level)) next.level = patch.level;
  if (typeof patch.language === "string" && patch.language.trim()) next.language = patch.language.trim().slice(0, 8);

  // Teaching language: only the nine supported languages are stored, and the voice
  // language follows the teaching language unless the student picks a different one.
  if (isLang(patch.preferredLanguage)) next.preferredLanguage = String(patch.preferredLanguage).toLowerCase();
  if (isLang(patch.voiceLanguage)) next.voiceLanguage = String(patch.voiceLanguage).toLowerCase();
  if (PROFICIENCY.includes(patch.languageProficiency)) next.languageProficiency = patch.languageProficiency;
  if (patch.languagePreferences && typeof patch.languagePreferences === "object") {
    const current = next.languagePreferences || {};
    const keepEnglishTerms = typeof patch.languagePreferences.keepEnglishTerms === "boolean"
      ? patch.languagePreferences.keepEnglishTerms
      : current.keepEnglishTerms;
    const script = ["native", "roman"].includes(patch.languagePreferences.script) ? patch.languagePreferences.script : current.script;
    const pace = ["slow", "normal", "fast"].includes(patch.languagePreferences.pace) ? patch.languagePreferences.pace : current.pace;
    next.languagePreferences = { keepEnglishTerms: Boolean(keepEnglishTerms), script, pace };
  }
  if (typeof patch.goals === "string") next.goals = patch.goals.trim().slice(0, 500);
  if (typeof patch.grade === "string") next.grade = patch.grade.trim().slice(0, 24);
  if (typeof patch.curriculum === "string") next.curriculum = patch.curriculum.trim().slice(0, 60);

  if (patch.age === null) next.age = null;
  else if (patch.age !== undefined) {
    const age = Number(patch.age);
    next.age = Number.isFinite(age) && age >= 5 && age <= 100 ? Math.round(age) : next.age;
  }

  if (patch.examDate === null) next.examDate = null;
  else if (typeof patch.examDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.examDate)) next.examDate = patch.examDate;

  if (Array.isArray(patch.subjects)) next.subjects = cleanList(patch.subjects, 12, 40);
  if (Array.isArray(patch.teachers)) next.teachers = cleanList(patch.teachers, 20, 40);
  if (Array.isArray(patch.weakTopics)) next.weakTopics = cleanList(patch.weakTopics, 20, 60);
  if (Array.isArray(patch.strongTopics)) next.strongTopics = cleanList(patch.strongTopics, 20, 60);
  if (Array.isArray(patch.accommodations)) {
    next.accommodations = cleanList(patch.accommodations, 4, 20).filter((id) => ACCOMMODATION_IDS.includes(id));
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

function topicAccuracy(attempts, topic) {
  const relevant = attempts.filter((attempt) => attempt.topic === topic && typeof attempt.correct === "number");
  if (relevant.length === 0) return null;
  const correct = relevant.reduce((sum, attempt) => sum + attempt.correct, 0);
  const total = relevant.reduce((sum, attempt) => sum + (attempt.total || 1), 0);
  return total ? correct / total : null;
}

export function adaptPlan({ classification, profile, attempts = [], mode = "step-by-step" }) {
  const effective = { ...defaultProfile(), ...(profile || {}) };
  const reasons = [];

  let level = LEVEL_IDS.has(effective.level) ? effective.level : "school";
  let levelSource = "profile";
  if (effective.age && !profile?.level) {
    level = levelFromAge(effective.age);
    levelSource = "age";
    reasons.push(`Age ${effective.age} places the student at ${level} level.`);
  } else if (effective.age && levelFromAge(effective.age) !== level) {
    reasons.push(`Age ${effective.age} would suggest ${levelFromAge(effective.age)}, but the profile level ${level} takes precedence.`);
  } else if (effective.grade) {
    levelSource = "grade";
  }

  const topic = classification.topic;
  const accuracy = topicAccuracy(attempts, topic);
  const weakMatch = Boolean(topic && (
    effective.weakTopics?.includes(topic)
    || effective.weakTopics?.includes(classification.subjectName)
    || (accuracy !== null && accuracy < 0.6)
  ));
  const strongMatch = Boolean(topic && (
    effective.strongTopics?.includes(topic)
    || (accuracy !== null && accuracy >= 0.8)
  ));

  if (weakMatch) {
    reasons.push(accuracy !== null
      ? `${Math.round(accuracy * 100)}% accuracy on ${topic} in recent practice.`
      : `${topic} is on the student's weak-topic list.`);
  }
  if (strongMatch) reasons.push(`${topic} is already strong, so the basics are compressed.`);

  let depth = "standard";
  if (classification.intent === "quiz") depth = "quiz";
  else if (mode === "simple") depth = "brief";
  else if (mode === "exam") depth = "exam";
  else if (mode === "interactive") depth = "guided";
  else if (weakMatch) depth = "guided";
  else if (strongMatch) depth = "brief";

  const pacing = weakMatch ? "slow" : strongMatch ? "fast" : "normal";
  const examples = weakMatch ? 2 : strongMatch ? 1 : 1;
  const plain = level === "school" || effective.accommodations.includes("esl") || effective.accommodations.includes("dyslexia");

  const accommodations = (effective.accommodations || [])
    .filter((id) => ACCOMMODATION_IDS.includes(id))
    .map((id) => ({ id, guidance: ACCOMMODATIONS[id] }));

  return {
    level,
    levelSource,
    language: effective.language || "en",
    depth,
    pacing,
    examples,
    vocabulary: plain ? "plain" : "technical",
    weakMatch,
    strongMatch,
    accuracy: accuracy === null ? null : Number(accuracy.toFixed(2)),
    accommodations,
    reasons,
  };
}

export function adaptationPrompt(adaptation) {
  const parts = [
    `Adaptive plan: depth ${adaptation.depth}, pacing ${adaptation.pacing}, vocabulary ${adaptation.vocabulary}.`,
  ];
  if (adaptation.depth === "brief") parts.push("The student knows this topic: skip the definitions and go straight to the method and the answer.");
  if (adaptation.depth === "guided") parts.push("The student is weak here: give one worked step at a time and ask the student to attempt the next step before continuing.");
  if (adaptation.depth === "exam") parts.push("Frame the answer as an examiner would mark it: method marks, then the final answer, then the common trap.");
  if (adaptation.pacing === "slow") parts.push("Check understanding after every two steps.");
  if (adaptation.examples > 1) parts.push("Include a second, shorter worked example.");
  for (const accommodation of adaptation.accommodations) parts.push(`Accessibility: ${accommodation.guidance}`);
  return parts.join(" ");
}

export function adaptationSummary(adaptation) {
  return {
    level: adaptation.level,
    levelSource: adaptation.levelSource,
    depth: adaptation.depth,
    pacing: adaptation.pacing,
    vocabulary: adaptation.vocabulary,
    weakTopic: adaptation.weakMatch,
    strongTopic: adaptation.strongMatch,
    accuracy: adaptation.accuracy,
    accommodations: adaptation.accommodations.map((entry) => entry.id),
    reasons: adaptation.reasons,
  };
}
