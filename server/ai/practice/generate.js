// Practice papers generated from an uploaded document. Every item carries the page
// and chapter it came from, so a student can check the answer against the book. The
// offline generator is extractive — it blanks, reorders and questions real sentences
// — so it can never state a fact the document does not contain. A connected model may
// write better items, but each one is checked against the chunk it cites.
import { randomUUID } from "node:crypto";
import { read, mutate } from "../store.js";
import { getDocument } from "../rag.js";
import { tokenize } from "../classifier.js";
import { teachingLevel, levelById, checkStructure } from "../levels.js";
import { chatComplete } from "../providers.js";
import { configuredSync } from "../model/index.js";

export const QUESTION_FORMATS = [
  { id: "mcq", label: "Multiple choice", objective: true, defaultMarks: 1 },
  { id: "true-false", label: "True / False", objective: true, defaultMarks: 1 },
  { id: "fill-blank", label: "Fill in the blanks", objective: true, defaultMarks: 1 },
  { id: "short", label: "Short answer", objective: false, defaultMarks: 3 },
  { id: "long", label: "Long answer", objective: false, defaultMarks: 6 },
  { id: "descriptive", label: "Descriptive", objective: false, defaultMarks: 8 },
  { id: "numerical", label: "Numerical problem", objective: false, defaultMarks: 4 },
  { id: "case-study", label: "Case study", objective: false, defaultMarks: 6 },
  { id: "application", label: "Application based", objective: false, defaultMarks: 5 },
  { id: "research", label: "Research question", objective: false, defaultMarks: 10 },
];

export const DIFFICULTIES = ["beginner", "intermediate", "advanced", "professional", "research"];
const FORMAT_IDS = QUESTION_FORMATS.map((format) => format.id);

// Deterministic generator so the same paper can be regenerated exactly, and a new
// seed produces a genuinely different paper.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sentenceList(text) {
  return (String(text).match(/[^.!?\u0964\u0965]+[.!?\u0964\u0965]*/g) || [])
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter((sentence) => sentence.split(/\s+/).length >= 6 && sentence.length <= 320);
}

const STOP = new Set(["the", "and", "for", "that", "with", "from", "this", "these", "those", "into", "when", "then", "than", "have", "has", "had", "are", "was", "were", "which", "their", "there", "will", "would", "can", "could", "may", "might", "must", "should", "not", "but", "also", "such", "each", "other", "more", "most", "some", "any", "all", "its", "his", "her", "they", "them", "you", "your", "our", "about", "because", "while", "where", "what", "who", "how", "why"]);

function keywords(text) {
  return [...new Set(tokenize(text).filter((token) => token.length > 3 && !STOP.has(token)))];
}

function keyTerm(sentence) {
  const words = sentence.split(/\s+/);
  const candidates = words.filter((word) => /^[A-Za-z][A-Za-z-]{4,}$/.test(word) && !STOP.has(word.toLowerCase()));
  if (!candidates.length) return null;
  return candidates.sort((a, b) => b.length - a.length)[0];
}

function definitionSentences(chunks) {
  return chunks
    .flatMap((chunk) => sentenceList(chunk.text).map((sentence) => ({ sentence, chunk })))
    .filter(({ sentence }) => /\b(is|are|means|refers to|defined as|consists of)\b/i.test(sentence));
}

function numericSentences(chunks) {
  return chunks
    .flatMap((chunk) => sentenceList(chunk.text).map((sentence) => ({ sentence, chunk })))
    .filter(({ sentence }) => /\d/.test(sentence));
}

function overlap(a, b) {
  const left = new Set(keywords(a));
  const right = new Set(keywords(b));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

function shuffle(list, random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function marksFor(formatId, difficulty) {
  const format = QUESTION_FORMATS.find((entry) => entry.id === formatId);
  const weight = { beginner: 1, intermediate: 1.25, advanced: 1.5, professional: 1.75, research: 2 }[difficulty] || 1;
  return Math.max(1, Math.round((format?.defaultMarks || 1) * weight));
}

function itemBase({ formatId, difficulty, chunk, document, answer, explanation, prompt, options = null, requiresOutside = false }) {
  return {
    id: randomUUID(),
    format: formatId,
    formatLabel: QUESTION_FORMATS.find((entry) => entry.id === formatId)?.label || formatId,
    difficulty,
    marks: marksFor(formatId, difficulty),
    prompt,
    options,
    answer,
    explanation,
    page: chunk.page,
    chapter: chunk.section || null,
    reference: `${document.title}${chunk.section ? ` · ${chunk.section}` : ""}, page ${chunk.page}`,
    sourceText: chunk.text.slice(0, 600),
    requiresOutside,
  };
}

/* ------------------------------------------------------------------ */
/* Offline (extractive) generation                                     */
/* ------------------------------------------------------------------ */

function generateOffline({ chunks, document, formats, difficulty, count, random }) {
  const items = [];
  const definitions = shuffle(definitionSentences(chunks), random);
  const numbers = shuffle(numericSentences(chunks), random);
  const general = shuffle(chunks.flatMap((chunk) => sentenceList(chunk.text).map((sentence) => ({ sentence, chunk }))), random);
  const termPool = [...new Set(general.map(({ sentence }) => keyTerm(sentence)).filter(Boolean))];

  const perFormat = Math.max(1, Math.ceil(count / Math.max(1, formats.length)));

  const addMcq = () => {
    const pool = definitions.length ? definitions : general;
    for (const { sentence, chunk } of pool) {
      if (items.filter((item) => item.format === "mcq").length >= perFormat) return;
      const term = keyTerm(sentence);
      if (!term) continue;
      const distractors = termPool.filter((entry) => entry.toLowerCase() !== term.toLowerCase()).slice(0, 12);
      if (distractors.length < 3) continue;
      const options = shuffle([term, ...shuffle(distractors, random).slice(0, 3)], random);
      items.push(itemBase({
        formatId: "mcq",
        difficulty,
        chunk,
        document,
        prompt: `Complete the statement from ${chunk.section ? `the chapter "${chunk.section}"` : "the document"}: "${sentence.replace(term, "______")}"`,
        options,
        answer: term,
        explanation: `The document says: "${sentence}" (page ${chunk.page}).`,
      }));
    }
  };

  const addTrueFalse = () => {
    const pool = definitions.length ? definitions : general;
    for (const { sentence, chunk } of pool) {
      if (items.filter((item) => item.format === "true-false").length >= perFormat) return;
      const term = keyTerm(sentence);
      if (!term) continue;
      const flip = random() < 0.5;
      const other = termPool.find((entry) => entry.toLowerCase() !== term.toLowerCase());
      if (flip && !other) continue;
      const prompt = flip ? sentence.replace(term, other) : sentence;
      items.push(itemBase({
        formatId: "true-false",
        difficulty,
        chunk,
        document,
        prompt: `True or false, according to the document: "${prompt}"`,
        options: ["True", "False"],
        answer: flip ? "False" : "True",
        explanation: flip
          ? `The document says "${sentence}" (page ${chunk.page}); "${other}" replaces "${term}".`
          : `The document states this on page ${chunk.page}.`,
      }));
    }
  };

  const addFill = () => {
    const pool = definitions.length ? definitions : general;
    for (const { sentence, chunk } of pool) {
      if (items.filter((item) => item.format === "fill-blank").length >= perFormat) return;
      const term = keyTerm(sentence);
      if (!term) continue;
      items.push(itemBase({
        formatId: "fill-blank",
        difficulty,
        chunk,
        document,
        prompt: sentence.replace(term, "__________"),
        answer: term,
        explanation: `Missing word: "${term}" (page ${chunk.page}).`,
      }));
    }
  };

  const addShort = () => {
    for (const { sentence, chunk } of general) {
      if (items.filter((item) => item.format === "short").length >= perFormat) return;
      const term = keyTerm(sentence);
      if (!term) continue;
      items.push(itemBase({
        formatId: "short",
        difficulty,
        chunk,
        document,
        prompt: `In two or three sentences, explain "${term}" as the document presents it${chunk.section ? ` in "${chunk.section}"` : ""}.`,
        answer: sentence,
        explanation: `Marking guide: award marks for the points in "${sentence}" (page ${chunk.page}).`,
      }));
    }
  };

  const addLong = () => {
    const grouped = new Map();
    for (const entry of general) {
      const key = entry.chunk.section || `page-${entry.chunk.page}`;
      if (!grouped.has(key)) grouped.set(key, { chunk: entry.chunk, sentences: [] });
      const bucket = grouped.get(key);
      if (bucket.sentences.length < 4) bucket.sentences.push(entry.sentence);
    }
    for (const { chunk, sentences } of grouped.values()) {
      if (items.filter((item) => item.format === "long").length >= perFormat) return;
      if (sentences.length < 2) continue;
      items.push(itemBase({
        formatId: "long",
        difficulty,
        chunk,
        document,
        prompt: `Write a structured answer on "${chunk.section || `the content of page ${chunk.page}`}". Use at least three points from the document.`,
        answer: sentences.join(" "),
        explanation: `Marking guide: one mark per accurate point from pages around ${chunk.page}, plus structure.`,
      }));
    }
  };

  const addDescriptive = () => {
    const seen = new Set();
    for (const { chunk } of general) {
      const key = chunk.section || `page-${chunk.page}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (items.filter((item) => item.format === "descriptive").length >= perFormat) return;
      const sentences = sentenceList(chunk.text).slice(0, 5);
      if (sentences.length < 3) continue;
      items.push(itemBase({
        formatId: "descriptive",
        difficulty,
        chunk,
        document,
        prompt: `Discuss ${chunk.section ? `"${chunk.section}"` : `the topic on page ${chunk.page}`} in about 150 words, using the document's own evidence.`,
        answer: sentences.join(" "),
        explanation: `Expected content: ${sentences.length} documented points from page ${chunk.page}. Anything beyond the document must be marked separately.`,
        requiresOutside: false,
      }));
    }
  };

  const addNumerical = () => {
    for (const { sentence, chunk } of numbers) {
      if (items.filter((item) => item.format === "numerical").length >= perFormat) return;
      const numbers = sentence.match(/-?\d+(?:\.\d+)?/g) || [];
      if (!numbers.length) continue;
      items.push(itemBase({
        formatId: "numerical",
        difficulty,
        chunk,
        document,
        prompt: `From ${chunk.section ? `"${chunk.section}"` : `page ${chunk.page}`}: ${sentence.replace(numbers[0], "_____")} State the missing value and the unit.`,
        answer: numbers[0],
        explanation: `The document gives ${numbers[0]} on page ${chunk.page}. If a calculation is needed, the method must be shown separately.`,
      }));
    }
  };

  const addCaseStudy = () => {
    for (const { chunk, sentences } of [...general.reduce((map, entry) => {
      const key = entry.chunk.id;
      if (!map.has(key)) map.set(key, { chunk: entry.chunk, sentences: [] });
      if (map.get(key).sentences.length < 3) map.get(key).sentences.push(entry.sentence);
      return map;
    }, new Map()).values()]) {
      if (items.filter((item) => item.format === "case-study").length >= perFormat) return;
      if (sentences.length < 2) continue;
      const term = keyTerm(sentences[0]);
      if (!term) continue;
      items.push(itemBase({
        formatId: "case-study",
        difficulty,
        chunk,
        document,
        prompt: `A class is studying ${chunk.section ? `"${chunk.section}"` : "this chapter"}. A student summarises it as: "${sentences[0]}" Which concept from the document does this describe, and what is one limitation of that summary?`,
        answer: `${term}. ${sentences.slice(1).join(" ")}`,
        explanation: `Look for the concept named in "${sentences[0]}" and any correction the document makes on page ${chunk.page}.`,
      }));
    }
  };

  const addApplication = () => {
    for (const { chunk, sentences } of [...general.reduce((map, entry) => {
      const key = entry.chunk.id;
      if (!map.has(key)) map.set(key, { chunk: entry.chunk, sentences: [] });
      if (map.get(key).sentences.length < 2) map.get(key).sentences.push(entry.sentence);
      return map;
    }, new Map()).values()]) {
      if (items.filter((item) => item.format === "application").length >= perFormat) return;
      const term = keyTerm(sentences[0]);
      if (!term) continue;
      items.push(itemBase({
        formatId: "application",
        difficulty,
        chunk,
        document,
        prompt: `Describe one situation where ${term} would matter, and justify it with a statement from ${chunk.section ? `"${chunk.section}"` : `page ${chunk.page}`}.`,
        answer: `${sentences[0]} — the application must follow from this statement.`,
        explanation: `Marks: one for a valid situation, one for the documented justification (page ${chunk.page}). Situations outside the document must be labelled as such.`,
        requiresOutside: true,
      }));
    }
  };

  const addResearch = () => {
    for (const { chunk, sentences } of [...general.reduce((map, entry) => {
      const key = entry.chunk.id;
      if (!map.has(key)) map.set(key, { chunk: entry.chunk, sentences: [] });
      if (map.get(key).sentences.length < 3) map.get(key).sentences.push(entry.sentence);
      return map;
    }, new Map()).values()]) {
      if (items.filter((item) => item.format === "research").length >= perFormat) return;
      if (sentences.length < 2) continue;
      items.push(itemBase({
        formatId: "research",
        difficulty: "research",
        chunk,
        document,
        prompt: `The document claims: "${sentences[0]}" Design a study that could test this claim. State the hypothesis, the variables, the measurement and one threat to validity.`,
        answer: `Hypothesis: ${sentences[0]} Design: compare the conditions the document describes, measure the stated quantity, control the alternatives. Threat to validity: the document does not report a sample or a control, so any study must supply both.`,
        explanation: `Marks: hypothesis (2), variables and measurement (4), validity threat (2), grounded reference to page ${chunk.page} (2).`,
        requiresOutside: true,
      }));
    }
  };

  const generators = {
    mcq: addMcq,
    "true-false": addTrueFalse,
    "fill-blank": addFill,
    short: addShort,
    long: addLong,
    descriptive: addDescriptive,
    numerical: addNumerical,
    "case-study": addCaseStudy,
    application: addApplication,
    research: addResearch,
  };
  for (const format of formats) generators[format]?.();
  return items.slice(0, count);
}

/* ------------------------------------------------------------------ */
/* Model generation (validated against the document)                   */
/* ------------------------------------------------------------------ */

async function generateWithModel({ chunks, document, formats, difficulty, count, language }) {
  const level = levelById(difficulty) || teachingLevel("intermediate");
  const material = chunks.slice(0, 8).map((chunk) => `[page ${chunk.page}${chunk.section ? ` · ${chunk.section}` : ""}] ${chunk.text.slice(0, 700)}`).join("\n\n");
  const { content } = await chatComplete([
    {
      role: "system",
      content: [
        `You write exam questions from an uploaded ${language === "en" ? "English" : language} document.`,
        `Difficulty: ${level.label}. ${level.promise}`,
        `Allowed formats: ${formats.join(", ")}.`,
        "Return JSON only:",
        '{"items":[{"format":"mcq","prompt":"...","options":["..."],"answer":"...","explanation":"...","page":3,"chapter":"..."}]}',
        "Every item must be answerable from the quoted document text, and its page must be one of the pages supplied.",
        "Never invent facts, numbers, authors or references that are not in the material.",
        "For a research item, ask for a hypothesis, method, measurement or limitation rather than a definition.",
        "Material:",
        material,
      ].join("\n"),
    },
    { role: "user", content: `Write ${count} questions.` },
  ], { temperature: 0.3, maxTokens: 2600 });
  const match = String(content || "").match(/\{[\s\S]*\}/);
  if (!match) return [];
  const parsed = JSON.parse(match[0]);
  const items = [];
  for (const raw of Array.isArray(parsed.items) ? parsed.items : []) {
    const format = FORMAT_IDS.includes(raw.format) ? raw.format : null;
    const prompt = String(raw.prompt || "").trim();
    const answer = String(raw.answer || "").trim();
    if (!format || !prompt || !answer) continue;
    const chunk = chunks.find((entry) => entry.page === Number(raw.page)) || chunks[0];
    // The answer must be supported by the page it cites; otherwise the item is a
    // model invention and is dropped rather than shown as document practice.
    const support = overlap(`${answer} ${prompt}`, chunk.text);
    if (support < 0.2) continue;
    items.push(itemBase({
      formatId: format,
      difficulty,
      chunk,
      document,
      prompt,
      options: Array.isArray(raw.options) ? raw.options.map((option) => String(option).slice(0, 200)) : null,
      answer,
      explanation: String(raw.explanation || `Supported by page ${chunk.page}.`).slice(0, 800),
      requiresOutside: format === "research" || format === "application",
    }));
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Paper assembly                                                      */
/* ------------------------------------------------------------------ */

export function chapterList(document) {
  const chapters = new Map();
  for (const chunk of document.chunks || []) {
    const key = chunk.section || "Unsectioned";
    if (!chapters.has(key)) chapters.set(key, { chapter: key, pages: [], chunks: 0 });
    const bucket = chapters.get(key);
    bucket.chunks += 1;
    if (!bucket.pages.includes(chunk.page)) bucket.pages.push(chunk.page);
  }
  return [...chapters.values()].map((bucket) => ({ ...bucket, pages: bucket.pages.sort((a, b) => a - b) }));
}

export async function generatePracticePaper(identity, body = {}) {
  const document = await getDocument(identity, body.documentId);
  if (!document) {
    const error = new Error("Upload a document first, then generate practice from it.");
    error.statusCode = 404;
    throw error;
  }
  const difficulty = DIFFICULTIES.includes(body.difficulty) ? body.difficulty : "intermediate";
  const requested = Array.isArray(body.formats) && body.formats.length ? body.formats.filter((format) => FORMAT_IDS.includes(format)) : ["mcq", "short", "long"];
  if (!requested.length) {
    const error = new Error(`Choose at least one format: ${FORMAT_IDS.join(", ")}.`);
    error.statusCode = 422;
    throw error;
  }
  const scope = ["chapter", "topic", "document", "custom"].includes(body.scope) ? body.scope : "document";
  const chapter = String(body.chapter || "").trim();
  const pages = Array.isArray(body.pages) ? body.pages.map(Number).filter(Number.isFinite) : [];
  let chunks = document.chunks || [];
  if (scope === "chapter") {
    if (!chapter) {
      const error = new Error("Choose a chapter for chapter-wise practice.");
      error.statusCode = 422;
      throw error;
    }
    chunks = chunks.filter((chunk) => (chunk.section || "Unsectioned") === chapter);
  } else if (scope === "custom" && pages.length) {
    chunks = chunks.filter((chunk) => pages.includes(chunk.page));
  }
  if (!chunks.length) {
    const error = new Error("No text in the document matches that selection.");
    error.statusCode = 422;
    throw error;
  }
  const count = Math.max(1, Math.min(Number(body.count) || 10, 40));
  const seed = Number(body.seed) || Math.floor(Math.random() * 1e9);
  const random = mulberry32(seed);

  let items = [];
  let generator = "extractive";
  if (configuredSync()) {
    try {
      items = await generateWithModel({ chunks, document, formats: requested, difficulty, count, language: document.metadata?.language || "en" });
      if (items.length) generator = "language-model";
    } catch {
      items = [];
    }
  }
  if (!items.length) items = generateOffline({ chunks, document, formats: requested, difficulty, count, random });

  if (!items.length) {
    const error = new Error("This document does not contain enough text for the chosen formats. Try another format or a different chapter.");
    error.statusCode = 422;
    throw error;
  }

  const paper = {
    id: randomUUID(),
    collegeId: identity.collegeId,
    userId: identity.userId,
    documentId: document.id,
    documentTitle: document.title,
    title: `${document.title} · ${difficulty} practice`,
    scope,
    chapter: chapter || null,
    pages,
    difficulty,
    formats: requested,
    seed,
    generator,
    items,
    marks: items.reduce((sum, item) => sum + item.marks, 0),
    timeLimitMin: Math.max(5, Math.round(items.length * (difficulty === "research" ? 6 : 2.5))),
    createdAt: new Date().toISOString(),
  };
  await mutate((data) => {
    if (!Array.isArray(data.practice)) data.practice = [];
    data.practice.unshift(paper);
    if (data.practice.length > 200) data.practice.length = 200;
  });
  return { paper, chapters: chapterList(document) };
}

export async function listPracticePapers(identity) {
  return read((data) => (data.practice || [])
    .filter((paper) => paper.collegeId === identity.collegeId && paper.userId === identity.userId)
    .map((paper) => ({
      id: paper.id,
      title: paper.title,
      documentId: paper.documentId,
      documentTitle: paper.documentTitle,
      difficulty: paper.difficulty,
      scope: paper.scope,
      chapter: paper.chapter,
      items: paper.items.length,
      marks: paper.marks,
      timeLimitMin: paper.timeLimitMin,
      generator: paper.generator,
      createdAt: paper.createdAt,
    })));
}

export async function getPracticePaper(identity, paperId) {
  const paper = await read((data) => (data.practice || [])
    .find((entry) => entry.id === paperId && entry.collegeId === identity.collegeId && entry.userId === identity.userId));
  if (!paper) {
    const error = new Error("That practice paper does not exist.");
    error.statusCode = 404;
    throw error;
  }
  return paper;
}

// Regeneration keeps the document, scope, chapter, formats and difficulty, and takes
// a new seed so the paper is genuinely different rather than a relabelled copy.
export async function regeneratePracticePaper(identity, paperId, body = {}) {
  const previous = await getPracticePaper(identity, paperId);
  const { paper, chapters } = await generatePracticePaper(identity, {
    documentId: previous.documentId,
    scope: previous.scope,
    chapter: previous.chapter || "",
    pages: previous.pages || [],
    formats: (previous.items || []).map((item) => item.format).filter((format, index, list) => list.indexOf(format) === index),
    difficulty: previous.difficulty,
    count: previous.items?.length || 10,
    seed: Number(body.seed) || Math.floor(Math.random() * 1e9),
    regenerate: true,
  });
  await mutate((data) => {
    const stored = (data.practice || []).find((entry) => entry.id === paper.id);
    if (stored) stored.regeneratedFrom = previous.id;
  });
  return { paper: { ...paper, regeneratedFrom: previous.id }, chapters };
}

// Performance per document and per chapter, from the attempts the student has
// actually submitted. Attempts live in the shared progress log, so only rows of
// kind "practice-paper" are read here; nothing is estimated.
export async function practiceAnalytics(identity) {
  const data = await read((snapshot) => ({
    papers: (snapshot.practice || []).filter((paper) => paper.collegeId === identity.collegeId && paper.userId === identity.userId),
    attempts: (snapshot.progress || []).filter((row) => row.kind === "practice-paper" && row.collegeId === identity.collegeId && row.userId === identity.userId),
  }));
  const byPaper = new Map();
  for (const attempt of data.attempts) {
    const paperId = attempt.detail?.paperId;
    if (!paperId) continue;
    const list = byPaper.get(paperId) || [];
    list.push(attempt);
    byPaper.set(paperId, list);
  }
  const documents = new Map();
  const weak = new Map();
  for (const paper of data.papers) {
    const attempts = byPaper.get(paper.id) || [];
    const entry = documents.get(paper.documentId) || {
      documentId: paper.documentId,
      documentTitle: paper.documentTitle,
      papers: 0,
      attempts: 0,
      totalPercentage: 0,
      weakTopics: new Set(),
    };
    entry.papers += 1;
    for (const attempt of attempts) {
      entry.attempts += 1;
      entry.totalPercentage += Number(attempt.score) || 0;
      for (const topic of attempt.detail?.weakTopics || []) {
        entry.weakTopics.add(topic);
        weak.set(topic, (weak.get(topic) || 0) + 1);
      }
    }
    documents.set(paper.documentId, entry);
  }
  return {
    documents: [...documents.values()].map((entry) => ({
      documentId: entry.documentId,
      documentTitle: entry.documentTitle,
      papers: entry.papers,
      attempts: entry.attempts,
      average: entry.attempts ? Math.round(entry.totalPercentage / entry.attempts) : null,
      weakTopics: [...entry.weakTopics],
    })),
    weakTopics: [...weak.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count),
    attempts: data.attempts.length,
  };
}

export async function deletePracticePaper(identity, paperId) {
  const removed = await mutate((data) => {
    const before = (data.practice || []).length;
    data.practice = (data.practice || []).filter((entry) => !(entry.id === paperId && entry.collegeId === identity.collegeId && entry.userId === identity.userId));
    return before - data.practice.length;
  });
  if (!removed) {
    const error = new Error("That practice paper does not exist.");
    error.statusCode = 404;
    throw error;
  }
  return { deleted: true };
}

// Objective formats are marked exactly; written answers are scored by keyword
// coverage against the document answer, and the score is labelled as such so a
// teacher can review it.
export async function submitPracticeAttempt(identity, paperId, body = {}) {
  const paper = await getPracticePaper(identity, paperId);
  const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
  const results = paper.items.map((item) => {
    const given = String(answers[item.id] ?? "").trim();
    const objective = ["mcq", "true-false", "fill-blank"].includes(item.format);
    let correct = null;
    let score = 0;
    if (!given) {
      correct = false;
    } else if (objective) {
      correct = given.toLowerCase() === String(item.answer).toLowerCase();
      score = correct ? item.marks : 0;
    } else {
      const coverage = overlap(given, item.answer);
      correct = coverage >= 0.5;
      score = Math.round(item.marks * Math.min(1, coverage) * 10) / 10;
    }
    return {
      itemId: item.id,
      format: item.format,
      chapter: item.chapter,
      page: item.page,
      marks: item.marks,
      score,
      correct,
      given,
      expected: item.answer,
      reference: item.reference,
      reviewed: objective,
    };
  });
  const scored = results.reduce((sum, result) => sum + result.score, 0);
  const chapterStats = new Map();
  for (const result of results) {
    const key = result.chapter || `page ${result.page}`;
    if (!chapterStats.has(key)) chapterStats.set(key, { chapter: key, marks: 0, scored: 0, items: 0 });
    const bucket = chapterStats.get(key);
    bucket.marks += result.marks;
    bucket.scored += result.score;
    bucket.items += 1;
  }
  const chapters = [...chapterStats.values()].map((bucket) => ({
    ...bucket,
    percentage: bucket.marks ? Math.round((bucket.scored / bucket.marks) * 1000) / 10 : 0,
  })).sort((a, b) => a.percentage - b.percentage);

  const attempt = {
    id: randomUUID(),
    paperId: paper.id,
    collegeId: identity.collegeId,
    userId: identity.userId,
    at: new Date().toISOString(),
    marks: paper.marks,
    scored: Math.round(scored * 10) / 10,
    percentage: paper.marks ? Math.round((scored / paper.marks) * 1000) / 10 : 0,
    results,
    chapters,
    weakTopics: chapters.filter((chapter) => chapter.percentage < 60).map((chapter) => chapter.chapter),
  };
  await mutate((data) => {
    if (!Array.isArray(data.progress)) data.progress = [];
    data.progress.unshift({
      id: attempt.id,
      collegeId: identity.collegeId,
      userId: identity.userId,
      kind: "practice-paper",
      subject: paper.documentTitle,
      topic: paper.chapter || paper.documentTitle,
      score: attempt.percentage,
      total: 100,
      at: attempt.at,
      detail: { paperId: paper.id, scored: attempt.scored, marks: paper.marks, weakTopics: attempt.weakTopics },
    });
    if (data.progress.length > 2000) data.progress.length = 2000;
  });
  return { attempt };
}
