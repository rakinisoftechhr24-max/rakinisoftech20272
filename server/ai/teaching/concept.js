// The concept teaching engine: one call returns a complete lesson for a subject and
// concept at the chosen level, in the chosen language, following the twelve-section
// teaching sequence. Without a model the lesson is assembled from the verified
// knowledge pack and the quiz bank, and every section that cannot be filled from a
// source says so instead of inventing content.
import { knowledgeFor, knowledgeForSubject } from "../knowledge.js";
import { quizItems } from "../quizBank.js";
import { frames } from "../lang/frames.js";
import { langInfo, isLang } from "../lang/catalog.js";
import { answerIn } from "../lang/teaching.js";
import { teachingLevel, levelPrompt } from "../levels.js";
import { researchLesson, researchFrames } from "./research.js";
import { appliedLesson, appliedKeys, appliedHeadings } from "./applied.js";
import { conceptDiagram } from "../diagrams.js";
import { chatComplete } from "../providers.js";
import { configuredSync } from "../model/index.js";

export const CONCEPT_SECTIONS = [
  "introduction",
  "objectives",
  "definitions",
  "concepts",
  "steps",
  "examples",
  "applications",
  "visual",
  "practice",
  "assessment",
  "summary",
  "further",
];

const HEADINGS = {
  en: ["Introduction", "Learning objectives", "Definitions", "Core concepts", "Step by step", "Examples", "Applications", "Visual explanation", "Practice", "Assessment", "Summary", "Further learning"],
  mr: ["प्रस्तावना", "शिकण्याची उद्दिष्टे", "व्याख्या", "मूल संकल्पना", "टप्प्याटप्प्याने स्पष्टीकरण", "उदाहरणे", "उपयोग", "चित्राद्वारे स्पष्टीकरण", "सराव", "मूल्यमापन", "सारांश", "पुढील अभ्यास"],
  hi: ["परिचय", "सीखने के उद्देश्य", "परिभाषाएँ", "मूल अवधारणाएँ", "चरण-दर-चरण व्याख्या", "उदाहरण", "अनुप्रयोग", "चित्र द्वारा व्याख्या", "अभ्यास", "मूल्यांकन", "सारांश", "आगे का अध्ययन"],
  te: ["పరిచయం", "నేర్చుకునే లక్ష్యాలు", "నిర్వచనాలు", "ప్రాథమిక భావనలు", "దశల వారీ వివరణ", "ఉదాహరణలు", "అనువర్తనాలు", "చిత్ర వివరణ", "సాధన", "మూల్యాంకనం", "సారాంశం", "తదుపరి అధ్యయనం"],
  ta: ["அறிமுகம்", "கற்றல் நோக்கங்கள்", "வரையறைகள்", "அடிப்படைக் கருத்துகள்", "படிப்படியான விளக்கம்", "எடுத்துக்காட்டுகள்", "பயன்பாடுகள்", "பட விளக்கம்", "பயிற்சி", "மதிப்பீடு", "சுருக்கம்", "மேலும் கற்றல்"],
  kn: ["ಪರಿಚಯ", "ಕಲಿಕೆಯ ಉದ್ದೇಶಗಳು", "ವ್ಯಾಖ್ಯಾನಗಳು", "ಮೂಲ ಪರಿಕಲ್ಪನೆಗಳು", "ಹಂತ ಹಂತದ ವಿವರಣೆ", "ಉದಾಹರಣೆಗಳು", "ಅನ್ವಯಗಳು", "ಚಿತ್ರ ವಿವರಣೆ", "ಅಭ್ಯಾಸ", "ಮೌಲ್ಯಮಾಪನ", "ಸಾರಾಂಶ", "ಮುಂದಿನ ಕಲಿಕೆ"],
  bn: ["ভূমিকা", "শেখার উদ্দেশ্য", "সংজ্ঞা", "মূল ধারণা", "ধাপে ধাপে ব্যাখ্যা", "উদাহরণ", "প্রয়োগ", "চিত্রে ব্যাখ্যা", "অনুশীলন", "মূল্যায়ন", "সারাংশ", "আরও শেখা"],
  pa: ["ਜਾਣ-ਪਛਾਣ", "ਸਿੱਖਣ ਦੇ ਉਦੇਸ਼", "ਪਰਿਭਾਸ਼ਾਵਾਂ", "ਮੂਲ ਧਾਰਨਾਵਾਂ", "ਕਦਮ-ਦਰ-ਕਦਮ ਵਿਆਖਿਆ", "ਉਦਾਹਰਨਾਂ", "ਲਾਗੂਕਰਨ", "ਚਿੱਤਰ ਰਾਹੀਂ ਵਿਆਖਿਆ", "ਅਭਿਆਸ", "ਮੁਲਾਂਕਣ", "ਸਾਰ", "ਅੱਗੇ ਸਿੱਖਣਾ"],
  gu: ["પરિચય", "શીખવાના ઉદ્દેશ્યો", "વ્યાખ્યાઓ", "મૂળભૂત વિભાવનાઓ", "પગલાવાર સમજૂતી", "ઉદાહરણો", "ઉપયોગો", "ચિત્ર દ્વારા સમજૂતી", "અભ્યાસ", "મૂલ્યાંકન", "સારાંશ", "આગળનો અભ્યાસ"],
};

const SECTION_INDEX = {
  introduction: 0,
  objectives: 1,
  definitions: 2,
  concepts: 3,
  steps: 4,
  examples: 5,
  applications: 6,
  visual: 7,
  practice: 8,
  assessment: 9,
  summary: 10,
  further: 11,
};

export function headingsFor(language) {
  return HEADINGS[language] || HEADINGS.en;
}

function sectionTitles(language) {
  const headings = headingsFor(language);
  return Object.fromEntries(Object.entries(SECTION_INDEX).map(([key, index]) => [key, headings[index]]));
}

// Level changes what each section is asked for, so a research lesson is not a
// beginner lesson with longer paragraphs.
const LEVEL_DEPTH = {
  simple: { objectives: 1, definitions: 1, steps: 2, examples: 1, practice: 1, assessment: 1 },
  beginner: { objectives: 2, definitions: 2, steps: 4, examples: 1, practice: 2, assessment: 2 },
  intermediate: { objectives: 3, definitions: 3, steps: 6, examples: 2, practice: 3, assessment: 3 },
  advanced: { objectives: 4, definitions: 4, steps: 8, examples: 3, practice: 4, assessment: 4 },
  professional: { objectives: 4, definitions: 3, steps: 7, examples: 3, practice: 3, assessment: 3 },
  research: { objectives: 5, definitions: 5, steps: 8, examples: 3, practice: 4, assessment: 5 },
};

function depthFor(level) {
  return LEVEL_DEPTH[level?.id] || LEVEL_DEPTH.intermediate;
}

// Simple keeps five short sections. Adding the twelve-section sequence here would
// make "simple" the longest lesson on the page, which is the opposite of the level.
function simpleLesson({ subject, topic, language, knowledge }) {
  const titles = sectionTitles(language);
  const f = frames(language);
  const sections = [];
  const gaps = [];
  const add = (key, body, source = "knowledge") => sections.push({ key, title: titles[key], body: String(body).trim(), source });

  add("introduction", knowledge
    ? knowledge.summary.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")
    : "_No verified entry for this concept is stored yet._", knowledge ? "knowledge" : "gap");
  if (!knowledge) gaps.push("a verified entry for this concept");

  const definition = (knowledge?.definitions || [])[0];
  add("definitions", definition ? `- ${definition}` : "_No stored definition yet._", definition ? "knowledge" : "gap");

  const example = knowledge?.worked
    ? `**${f.example}** ${knowledge.worked.problem}\n\n**${f.answer}** ${knowledge.worked.answer}`
    : "_No worked example is stored yet._";
  add("examples", example, knowledge?.worked ? "knowledge" : "gap");

  const practice = quizItems({ subject, topic, count: 1 });
  add("practice", practice.length ? `${practice[0].prompt}` : "_No practice item is stored yet._", practice.length ? "quiz-bank" : "gap");

  add("summary", knowledge ? `- ${knowledge.summary.split(/(?<=[.!?])\s+/)[0]}` : "_Nothing verified to summarise yet._", knowledge ? "knowledge" : "gap");

  return { sections, gaps };
}

function offlineLesson({ subject, topic, level, language, knowledge }) {
  if (level?.id === "research") return researchLesson({ subject, topic, knowledge, language, level });
  if (level?.id === "simple") return simpleLesson({ subject, topic, language, knowledge });
  if (level?.id === "advanced" || level?.id === "professional") return appliedLesson({ subject, topic, knowledge, language, level });

  const titles = sectionTitles(language);
  const f = frames(language);
  const depth = depthFor(level);
  const sections = [];
  const gaps = [];

  const add = (key, body, source = "knowledge") => {
    sections.push({ key, title: titles[key], body: String(body).trim(), source });
  };

  add("introduction", knowledge
    ? knowledge.summary
    : "No verified entry for this concept is stored yet, so this lesson stays within what can be checked and says where the gap is.", knowledge ? "knowledge" : "gap");
  if (!knowledge) gaps.push("a verified entry for this concept");

  const objectives = [];
  if (knowledge) {
    objectives.push(`Explain ${knowledge.title.toLowerCase()} in your own words.`);
    if (knowledge.formulas?.length) objectives.push("Use the standard formulas correctly.");
    if (knowledge.worked) objectives.push(`Work through: ${knowledge.worked.problem}`);
    objectives.push(`Answer ${depth.assessment} check questions without notes.`);
  } else {
    objectives.push("State what you already know about this concept and what you need to find out.");
  }
  add("objectives", objectives.slice(0, depth.objectives).map((line, index) => `${index + 1}. ${line}`).join("\n"), knowledge ? "knowledge" : "gap");

  const definitions = (knowledge?.definitions || []).slice(0, depth.definitions);
  add("definitions", definitions.length
    ? definitions.map((line) => `- ${line}`).join("\n")
    : "_No stored definition for this concept yet._", definitions.length ? "knowledge" : "gap");
  if (!definitions.length && knowledge) gaps.push("stored definitions");

  if (knowledge) {
    const composed = answerIn({ language, knowledge, question: knowledge.title, classification: { subject, topic } });
    add("concepts", composed.body, composed.quality === "curated" ? "curated" : "knowledge");
  } else {
    add("concepts", `_No curated explanation is stored for this concept in ${langInfo(language).label}._`, "gap");
  }

  add("steps", knowledge?.steps?.length
    ? knowledge.steps.slice(0, depth.steps).map((step, index) => `${index + 1}. ${step}`).join("\n")
    : "_No worked method is stored for this concept yet._", knowledge?.steps?.length ? "knowledge" : "gap");

  const exampleLines = [];
  if (knowledge?.worked) {
    exampleLines.push(`**${f.example}** ${knowledge.worked.problem}`, "");
    for (const line of (knowledge.worked.working || []).slice(0, depth.steps)) exampleLines.push(`- ${line}`);
    exampleLines.push("", `**${f.answer}** ${knowledge.worked.answer}`);
  }
  if (knowledge?.pitfalls?.length) {
    exampleLines.push("", `**${f.mistakes}**`, ...knowledge.pitfalls.slice(0, 2).map((line) => `- ${line}`));
  }
  add("examples", exampleLines.length ? exampleLines.join("\n") : "_No worked example is stored for this concept yet._", exampleLines.length ? "knowledge" : "gap");

  add("applications", knowledge?.applications?.length
    ? knowledge.applications.slice(0, 4).map((line) => `- ${line}`).join("\n")
    : "_Applications are not recorded for this concept yet. The method above is what the applications build on._", knowledge?.applications?.length ? "knowledge" : "gap");

  const branches = (knowledge?.definitions || []).slice(0, 3).map((line) => line.split(":")[0].slice(0, 40)).filter(Boolean);
  const diagram = conceptDiagram({
    title: knowledge?.title || topic || "Lesson",
    center: knowledge?.title || topic || "Concept",
    branches: branches.length ? branches : ["definition", "method", "example"],
  });
  add("visual", `${diagram.svg}\n\n${branches.length ? `The diagram places ${branches.join(", ")} around ${knowledge?.title || topic}.` : "The diagram shows how the lesson is organised."}`, "generated");

  const practice = quizItems({ subject, topic, count: depth.practice });
  add("practice", practice.length
    ? practice.map((item, index) => [
      `${index + 1}. ${item.prompt}`,
      ...item.options.map((option, optionIndex) => `   ${String.fromCharCode(97 + optionIndex)}) ${option}`),
    ].join("\n")).join("\n\n")
    : "_No practice items are stored for this concept yet._", practice.length ? "quiz-bank" : "gap");

  add("assessment", practice.length
    ? practice.slice(0, depth.assessment).map((item, index) => `${index + 1}. ${item.prompt}\n   **${f.answer}:** ${item.answer} — ${item.explanation}`).join("\n\n")
    : "_Assessment items follow once practice items exist._", practice.length ? "quiz-bank" : "gap");

  const summaryLines = [];
  if (knowledge) summaryLines.push(`- ${knowledge.summary}`);
  if (knowledge?.formulas?.length) summaryLines.push(`- ${f.formula}: ${knowledge.formulas.map((formula) => `$${formula.latex}$`).join(", ")}`);
  if (knowledge?.pitfalls?.length) summaryLines.push(`- ${f.mistakes}: ${knowledge.pitfalls[0]}`);
  add("summary", summaryLines.length ? summaryLines.join("\n") : "_Nothing verified to summarise yet._", knowledge ? "knowledge" : "gap");

  const further = [];
  for (const source of knowledge?.sources || []) further.push(`- ${source.title}${source.page ? `, p. ${source.page}` : ""}`);
  for (const sibling of knowledgeForSubject(subject).filter((entry) => entry.topic !== topic).slice(0, 3)) {
    further.push(`- Next topic: ${sibling.title}`);
  }
  if (level?.id === "research") further.push("- Ask the Research level on this concept for methods, limitations and open problems.");
  add("further", further.length ? further.join("\n") : "_No further reading is recorded for this concept yet._", further.length ? "knowledge" : "gap");

  return { sections, gaps };
}

function renderLesson({ level, language, sections, meta }) {
  const lines = [
    `## ${meta.title}`,
    "",
    `_${langInfo(language).label} · ${level?.label || "Intermediate"} · ${meta.subject}${meta.topic ? ` · ${meta.topic}` : ""}_`,
    "",
  ];
  // The verified notes are written in English. When a section keeps English prose in
  // another language's lesson, say so once rather than letting it pass as translation.
  if (language !== "en" && sections.some((section) => !/[\u0900-\u0DFF]/.test(section.body) && /[A-Za-z]{4,}/.test(section.body))) {
    lines.push(`> ${frames(language).englishOnly}`, "");
  }
  for (const section of sections) lines.push(`### ${section.title}`, "", section.body, "");
  if (meta.gaps.length) {
    lines.push(`> **Honest gaps.** ${meta.gaps.join("; ")}. Add a verified entry or connect a language model for the rest.`, "");
  }
  return lines.join("\n");
}

const RESEARCH_KEYS = ["question", "established", "methods", "limitations", "gaps", "directions", "hypotheses", "assessment", "references"];

function sectionPlan(level, language) {
  if (level?.id === "research") {
    const f = researchFrames(language);
    return RESEARCH_KEYS.map((key) => `${key}: ${f[key]}`);
  }
  if (level?.id === "advanced" || level?.id === "professional") {
    const keys = appliedKeys(level.id);
    const titles = appliedHeadings(level.id, language);
    return keys.map((key, index) => `${key}: ${titles[index]}`);
  }
  const titles = sectionTitles(language);
  return CONCEPT_SECTIONS.map((key) => `${key}: ${titles[key]}`);
}

async function modelLesson({ subject, topic, question, level, language, knowledge }) {
  const titles = sectionTitles(language);
  const applied = level?.id === "advanced" || level?.id === "professional";
  const keys = level?.id === "research" ? RESEARCH_KEYS : applied ? appliedKeys(level.id) : CONCEPT_SECTIONS;
  const plan = sectionPlan(level, language).join("\n");
  const shape = keys.map((key) => `"${key}":"..."`).join(",");
  const { content } = await chatComplete([
    {
      role: "system",
      content: [
        `You are a ${subject} teacher writing a complete lesson in ${langInfo(language).label}.`,
        levelPrompt(level),
        "Return JSON only, no prose and no code fence:",
        `{"title":"...","sections":{${shape}}}`,
        `Every one of the ${keys.length} section keys must be present and non-empty.`,
        level?.id === "research"
          ? "Separate established findings from hypotheses. Never invent a paper, author, journal, DOI or statistic; if no source is recorded, say so in the references section."
          : "",
        "Write each section in the requested language; keep formulas, code, variable names and citations unchanged.",
        "Never invent a book, author, DOI or statistic. If you do not know a source, say so inside the section.",
        knowledge
          ? `Use this verified entry as the authority for facts: ${JSON.stringify(knowledge).slice(0, 5000)}`
          : "No verified entry exists for this concept; stay within established textbook knowledge and say where you are uncertain.",
        "The section plan is:",
        plan,
      ].join("\n"),
    },
    { role: "user", content: question || `Teach ${topic} in ${subject} at ${level?.label || "intermediate"} level.` },
  ], { temperature: 0.2, maxTokens: 2400 });
  const match = String(content || "").match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]);
  const researchTitles = researchFrames(language);
  const appliedTitles = applied ? appliedHeadings(level.id, language) : [];
  const titleFor = (key, index) => {
    if (level?.id === "research") return researchTitles[key];
    if (applied) return appliedTitles[index];
    return titles[key];
  };
  const sections = keys
    .map((key, index) => ({ key, title: titleFor(key, index), body: String(parsed?.sections?.[key] || "").trim(), source: "model" }))
    .filter((section) => section.body);
  if (sections.length < keys.length) return null;
  return { title: String(parsed.title || knowledge?.title || topic || "Lesson").slice(0, 160), sections };
}

export async function buildConceptLesson({ subject = "general", topic = "", question = "", levelId = "intermediate", language = "en" } = {}) {
  const level = teachingLevel(levelId) || teachingLevel("intermediate");
  const lang = isLang(language) ? String(language).toLowerCase() : "en";
  const knowledge = topic ? knowledgeFor(subject, topic) : null;
  const offline = offlineLesson({ subject, topic, level, language: lang, knowledge });
  let sections = offline.sections;
  let title = knowledge?.title || topic || question || "Lesson";
  let source = "knowledge-pack";
  let note = null;

  if (configuredSync()) {
    try {
      const generated = await modelLesson({ subject, topic, question, level, language: lang, knowledge });
      if (generated) {
        // A model section replaces the offline one only when it is not empty; the
        // offline sections stay as the fallback for anything the model skipped.
        const byKey = new Map(generated.sections.map((section) => [section.key, section]));
        sections = offline.sections.map((section) => byKey.get(section.key) || section);
        title = generated.title || title;
        source = "language-model";
      } else {
        note = "The model's lesson was incomplete, so the verified notes were used.";
      }
    } catch (error) {
      note = `The model could not be reached (${String(error.message).slice(0, 80)}); the lesson was built from the verified notes.`;
    }
  }

  const expectedKeys = level.id === "simple"
    ? ["introduction", "definitions", "examples", "practice", "summary"]
    : level.id === "research"
      ? RESEARCH_KEYS
      : level.id === "advanced" || level.id === "professional"
        ? appliedKeys(level.id)
        : CONCEPT_SECTIONS;
  const presentKeys = new Set(sections.filter((section) => section.body).map((section) => section.key));
  const missingKeys = expectedKeys.filter((key) => !presentKeys.has(key));
  const structure = {
    ok: missingKeys.length === 0,
    missing: missingKeys,
    words: sections.reduce((total, section) => total + section.body.split(/\s+/).filter(Boolean).length, 0),
    checkedAgainst: `${level.id} section plan`,
  };
  const meta = {
    title,
    subject,
    topic,
    level: level.id,
    levelLabel: level.label,
    language: lang,
    languageLabel: langInfo(lang).label,
    source,
    gaps: offline.gaps,
    note,
    generatedAt: new Date().toISOString(),
    sections: sections.map((section) => ({ key: section.key, title: section.title, source: section.source })),
    structure,
    hasKnowledge: Boolean(knowledge),
  };
  return { lesson: renderLesson({ level, language: lang, sections, meta }), sections, meta };
}

export function conceptCatalogue(subject) {
  return knowledgeForSubject(subject).map((entry) => ({ subject: entry.subject, topic: entry.topic, title: entry.title }));
}
