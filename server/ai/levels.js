// The five teaching levels are not labels on the same answer: each one changes the
// reasoning instructions, the answer structure, the depth budget and what the answer
// is not allowed to do. `research` in particular must never come back as a beginner
// explanation, so its structure is checked after generation.
//
// The student's stage (school, undergraduate, ...) is a separate axis in
// `taxonomy.js`; this file is about how deep a single explanation goes.

export const TEACHING_LEVELS = [
  {
    id: "simple",
    tier: 1,
    label: "Simple",
    promise: "Short, everyday language. One idea, one example.",
    register: "Use short sentences and everyday words. Define nothing unless the word is unavoidable; when it is, define it in one clause.",
    reasoning: "Answer the question directly, give one reason, then one tiny example. Do not introduce a second method or an edge case.",
    sections: ["Answer", "Why", "Try it"],
    words: { min: 50, max: 170 },
    allowed: ["one worked micro-example"],
    forbidden: ["derivations", "multi-step proofs", "literature", "a second method", "exam marking schemes"],
  },
  {
    id: "beginner",
    tier: 2,
    label: "Beginner",
    promise: "Foundations, basic examples and introductory exercises.",
    register: "Assume no prior knowledge. Introduce each term before using it, and keep the mathematics to one operation per line.",
    reasoning: "Build from the definition, show one worked example end to end, then set two introductory exercises with answers.",
    sections: ["What it is", "Why it matters", "Definitions", "Worked example", "Your turn", "Answers"],
    words: { min: 160, max: 420 },
    allowed: ["definitions", "one fully worked example", "two introductory exercises"],
    forbidden: ["research literature", "professional practice constraints", "unproven generalisations"],
  },
  {
    id: "intermediate",
    tier: 3,
    label: "Intermediate",
    promise: "Detailed concepts, applications, problem-solving and examples.",
    register: "Assume the basics are known. Use correct notation without re-defining elementary symbols.",
    reasoning: "Connect the concept to the method, solve a non-trivial problem with each step justified, then show an application and one common trap.",
    sections: ["Concept", "Method", "Worked problem", "Application", "Common mistake", "Practice", "Answers"],
    words: { min: 320, max: 800 },
    allowed: ["multi-step problems", "applications", "comparison of two methods"],
    forbidden: ["invented citations", "claims about current research without a source"],
  },
  {
    id: "advanced",
    tier: 4,
    label: "Advanced / Professional",
    promise: "Technical depth, complex problems, professional implementation.",
    register: "Use field-standard terminology, state assumptions explicitly, and keep the derivation rigorous.",
    reasoning: "State assumptions and the model, derive or justify the result, treat edge cases and failure modes, then show how a professional would implement and check it.",
    sections: ["Assumptions", "Derivation", "Edge cases", "Implementation", "Validation", "Limitations"],
    words: { min: 500, max: 1400 },
    allowed: ["derivations", "edge cases", "complexity or cost analysis", "implementation notes"],
    forbidden: ["hand-waving a step", "invented standards or clause numbers"],
  },
  {
    id: "professional",
    tier: 4,
    label: "Professional",
    promise: "Field practice: constraints, cost, risk and delivery.",
    register: "Write for a working professional: decisions, trade-offs, constraints, risk and verification.",
    reasoning: "Frame the decision, compare the options against constraints, name the risks and the checks that catch them, then give the recommended path.",
    sections: ["Decision", "Options and trade-offs", "Constraints", "Risks", "Verification", "Recommendation"],
    words: { min: 450, max: 1200 },
    allowed: ["trade-off tables", "cost and risk", "checklists"],
    forbidden: ["invented costs or regulations", "claims of compliance without evidence"],
  },
  {
    id: "research",
    tier: 5,
    label: "Research",
    promise: "Literature, methodology, evidence, gaps and research directions.",
    register: "Academic register. Separate established results from hypotheses, and name the evidence type behind each claim.",
    reasoning: "Frame the research question, summarise what is established (with the kind of evidence), describe the methods used and their limitations, state the open problems and gaps, then propose concrete research questions, designs and the measurement that would answer them.",
    sections: [
      "Research question",
      "Established findings",
      "Methods in the literature",
      "Limitations and threats to validity",
      "Open problems and gaps",
      "Proposed research directions",
      "Hypotheses and experiments",
      "References",
    ],
    words: { min: 700, max: 2000 },
    allowed: ["evidence types", "methodology", "limitations", "open problems", "hypotheses", "experiment designs"],
    forbidden: [
      "a beginner-level definition-only answer",
      "invented papers, authors, journals or DOIs",
      "presenting a hypothesis as an established finding",
      "a single unsourced claim presented as the state of the art",
    ],
  },
];

export const TEACHING_LEVEL_IDS = TEACHING_LEVELS.map((level) => level.id);

const BY_ID = new Map(TEACHING_LEVELS.map((level) => [level.id, level]));

// Engine modes that are not teaching levels keep their own hint and add no blueprint.
export const MODE_TO_LEVEL = {
  simple: "simple",
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
  professional: "professional",
  research: "research",
};

export function teachingLevel(mode) {
  const id = MODE_TO_LEVEL[String(mode || "").toLowerCase()];
  return id ? BY_ID.get(id) : null;
}

export function levelById(id) {
  return BY_ID.get(String(id || "").toLowerCase()) || null;
}

export function levelPrompt(level) {
  if (!level) return "";
  return [
    `Teaching level: ${level.label} — ${level.promise}`,
    `Register: ${level.register}`,
    `Reasoning: ${level.reasoning}`,
    `Structure: use these headings in this order — ${level.sections.join(" → ")}.`,
    `Depth: roughly ${level.words.min} to ${level.words.max} words; do not pad and do not truncate a required section.`,
    level.allowed.length ? `This level expects: ${level.allowed.join("; ")}.` : "",
    level.forbidden.length ? `Never do this at this level: ${level.forbidden.join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}

const HEADING_PATTERNS = {
  simple: [/answer/i, /why/i, /try/i],
  beginner: [/what it is/i, /why/i, /definition/i, /example/i, /your turn|exercise|practice/i, /answer/i],
  intermediate: [/concept/i, /method/i, /problem|example/i, /application/i, /mistake|trap/i, /practice|exercise/i, /answer/i],
  advanced: [/assumption/i, /derivation|deriv|proof/i, /edge case/i, /implementation/i, /validation|check/i, /limitation/i],
  professional: [/decision/i, /option|trade-?off/i, /constraint/i, /risk/i, /verification|check/i, /recommendation/i],
  research: [/research question/i, /established|finding|literature/i, /method/i, /limitation|threat/i, /open problem|gap/i, /direction|future work/i, /hypothes|experiment/i, /reference|bibliograph/i],
};

// Checks the shape of a generated answer. The model path uses this to refuse an
// answer that claims a level it did not deliver (a "research" reply with no methods,
// limitations or gaps is a beginner answer wearing a heading).
export function checkStructure(text, level) {
  if (!level) return { ok: true, missing: [] };
  const body = String(text || "");
  if (!body.trim()) return { ok: false, missing: level.sections };
  const patterns = HEADING_PATTERNS[level.id] || [];
  const missing = level.sections.filter((section, index) => {
    const pattern = patterns[index] || new RegExp(section.split(" ")[0], "i");
    return !pattern.test(body);
  });
  const words = body.split(/\s+/).filter(Boolean).length;
  const tooShort = words < Math.round(level.words.min * 0.45);
  return { ok: missing.length === 0 && !tooShort, missing, words, tooShort };
}

// A deterministic skeleton in the student's language: headings plus an explicit
// note about what the offline notes cannot supply. Used when no model is connected
// and when a model answer fails the structure check.
export function skeletonFor(level, { headings = null, topic = "", note = "" } = {}) {
  const titles = headings || level.sections;
  const lines = [`### ${topic || level.label}`, ""];
  if (note) lines.push(`_${note}_`, "");
  for (const title of titles) lines.push(`**${title}**`, "");
  return lines.join("\n");
}

export function levelSummary(level) {
  if (!level) return null;
  return {
    id: level.id,
    label: level.label,
    tier: level.tier,
    promise: level.promise,
    sections: level.sections,
    words: level.words,
  };
}
