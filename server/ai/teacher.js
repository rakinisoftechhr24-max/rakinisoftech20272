// Teacher tools. Everything is generated from the curated knowledge pack and the
// quiz bank, so a lesson plan, a paper and an answer key can be traced back to a
// named source instead of being invented by a model.
import { AGENTS_BY_ID } from "./agents.js";
import { knowledgeFor, KNOWLEDGE } from "./knowledge.js";
import { quizItems, findItem } from "./quizBank.js";
import { SUBJECTS } from "./taxonomy.js";
import { mutate, read } from "./store.js";

const SUBJECT_IDS = new Set(SUBJECTS.map((subject) => subject.id));

function teacherStore(data) {
  if (!data.teacher || typeof data.teacher !== "object") {
    data.teacher = { plans: [], papers: [], assignments: [], evaluations: [] };
  }
  for (const key of ["plans", "papers", "assignments", "evaluations"]) {
    if (!Array.isArray(data.teacher[key])) data.teacher[key] = [];
  }
  return data.teacher;
}

function requireSubject(subject) {
  const id = String(subject || "").trim();
  if (!SUBJECT_IDS.has(id)) {
    const error = new Error(`Unknown subject "${subject}". Choose one of: ${[...SUBJECT_IDS].join(", ")}.`);
    error.statusCode = 400;
    throw error;
  }
  return id;
}

function entryFor(subject, topic) {
  const entry = knowledgeFor(subject, topic);
  if (!entry) {
    const error = new Error(`No curated material for ${subject}/${topic} yet. Pick another topic.`);
    error.statusCode = 404;
    throw error;
  }
  return entry;
}

function clampMinutes(minutes) {
  const value = Number(minutes);
  return Number.isFinite(value) ? Math.max(20, Math.min(Math.round(value), 180)) : 45;
}

// The timeline is derived from the knowledge entry's own steps, so the plan teaches
// the method the tutor will use in chat.
export function buildLessonPlan({ subject, topic, level = "school", minutes = 45, objectives = [], classes = [] }) {
  const subjectId = requireSubject(subject);
  const entry = entryFor(subjectId, topic);
  const total = clampMinutes(minutes);
  const agent = AGENTS_BY_ID.get(subjectId);
  // Shares are floored and the remainder is handed out one minute at a time, so the
  // blocks always add up to the lesson length the teacher asked for.
  const agenda = [
    { label: "Hook", share: 0.1, activity: "Ask one question that the topic answers", detail: entry.checks?.[0] || `Why does ${entry.title.toLowerCase()} matter?` },
    { label: "Objectives", share: 0.1, activity: "State what students will be able to do", detail: (objectives.length ? objectives : entry.definitions?.slice(0, 2) || []).join("; ") || entry.summary },
    { label: "Teach the method", share: 0.35, activity: "Work through the method on the board", detail: (entry.steps || []).map((step, index) => `${index + 1}. ${step}`).join(" ") },
    { label: "Worked example", share: 0.25, activity: "Solve one problem together", detail: entry.worked ? `${entry.worked.problem} ${entry.worked.working?.join(" ")}` : entry.summary },
    { label: "Guided practice", share: 0.15, activity: "Students solve a parallel problem while you circulate", detail: (entry.checks || []).join(" ") },
    { label: "Exit check", share: 0.05, activity: "Collect one answer per student", detail: entry.checks?.[0] || "Explain the method in your own words." },
  ];
  const lengths = agenda.map((block) => Math.max(1, Math.floor(total * block.share)));
  let remainder = total - lengths.reduce((sum, length) => sum + length, 0);
  for (let index = 0; remainder > 0; index = (index + 1) % lengths.length) {
    lengths[index] += 1;
    remainder -= 1;
  }
  const blocks = [];
  let clock = 0;
  agenda.forEach((block, index) => {
    blocks.push({ start: clock, minutes: lengths[index], label: block.label, activity: block.activity, detail: block.detail });
    clock += lengths[index];
  });

  return {
    id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "lesson-plan",
    title: `${entry.title} — ${total} minute lesson`,
    subject: subjectId,
    topic: entry.topic || topic,
    level,
    minutes: total,
    classes,
    objectives: (objectives.length ? objectives : entry.definitions?.slice(0, 3) || [entry.summary]),
    blocks,
    misconceptions: entry.pitfalls || [],
    checks: entry.checks || [],
    homework: entry.worked ? `Attempt a similar problem: ${entry.worked.problem} without looking at the worked steps.` : "Write the method from memory, then compare.",
    differentiation: {
      support: entry.definitions?.[0] ? `Give the definition first: ${entry.definitions[0]}` : "Give the first step and ask for the second.",
      stretch: entry.formulas?.[0] ? `Ask for the general case using $${entry.formulas[0].latex}$.` : "Ask for a second method and a comparison.",
    },
    teacherNotes: `${agent?.name || "Subject teacher"}: ${agent?.tagline || ""}`.trim(),
    sources: entry.sources || [],
    createdAt: new Date().toISOString(),
  };
}

export async function saveLessonPlan(identity, plan) {
  return mutate((data) => {
    const store = teacherStore(data);
    const record = { ...plan, collegeId: identity.collegeId, userId: identity.userId };
    store.plans.unshift(record);
    store.plans.length = Math.min(store.plans.length, 200);
    return record;
  });
}

export async function listLessonPlans(identity, { limit = 50 } = {}) {
  return read((data) => (data.teacher?.plans || [])
    .filter((plan) => plan.collegeId === identity.collegeId && plan.userId === identity.userId)
    .slice(0, limit));
}

export async function deleteLessonPlan(identity, id) {
  return mutate((data) => {
    const store = teacherStore(data);
    const before = store.plans.length;
    store.plans = store.plans.filter((plan) => !(plan.id === id && plan.collegeId === identity.collegeId && plan.userId === identity.userId));
    return { removed: before - store.plans.length };
  });
}

function shuffled(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function parseCheckAnswer(check) {
  const match = String(check).match(/\(Answer:\s*([\s\S]+)\)\s*$/i);
  return match ? match[1].trim() : null;
}

export function buildQuestionPaper({ subject, topics = [], count = 6, level, difficulty, title }) {
  const subjectId = requireSubject(subject);
  const wanted = Math.max(3, Math.min(Number(count) || 6, 20));
  const topicList = (Array.isArray(topics) ? topics : [topics]).filter(Boolean);

  let pool = quizItems({ subject: subjectId, count: 40, level, });
  if (topicList.length) {
    const filtered = pool.filter((item) => topicList.includes(item.topic));
    if (filtered.length) pool = filtered;
  }
  if (difficulty) {
    const filtered = pool.filter((item) => item.difficulty === difficulty);
    if (filtered.length) pool = filtered;
  }
  if (pool.length === 0) {
    const error = new Error(`The question bank has no items for ${subjectId}. Choose another subject.`);
    error.statusCode = 404;
    throw error;
  }

  const mcqCount = Math.min(wanted, pool.length);
  const sectionA = shuffled(pool).slice(0, mcqCount).map((item, index) => ({
    number: index + 1,
    type: "mcq",
    marks: 1,
    prompt: item.prompt,
    options: item.options,
    answer: item.answer,
    explanation: item.explanation,
    sourceId: item.id,
  }));

  const entries = (topicList.length ? topicList : SUBJECTS.find((entry) => entry.id === subjectId)?.topics.map((topic) => topic.id) || [])
    .map((topic) => knowledgeFor(subjectId, topic))
    .filter(Boolean);

  const shortAnswers = [];
  const longAnswers = [];
  for (const entry of entries) {
    for (const check of entry.checks || []) {
      if (shortAnswers.length >= 4) break;
      shortAnswers.push({
        number: sectionA.length + shortAnswers.length + 1,
        type: "short",
        marks: 3,
        prompt: check,
        answer: parseCheckAnswer(check) || `See the method for ${entry.title}.`,
        explanation: entry.summary,
        sourceId: entry.id,
      });
    }
    if (longAnswers.length < 2 && entry.worked) {
      longAnswers.push({
        number: sectionA.length + shortAnswers.length + longAnswers.length + 1,
        type: "long",
        marks: 6,
        prompt: entry.worked.problem,
        answer: entry.worked.answer,
        explanation: (entry.worked.working || []).join(" "),
        sourceId: entry.id,
      });
    }
  }

  const questions = [...sectionA, ...shortAnswers, ...longAnswers];
  const totalMarks = questions.reduce((sum, question) => sum + question.marks, 0);
  return {
    id: `paper-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "question-paper",
    title: title || `${subjectId} question paper`,
    subject: subjectId,
    topics: topicList,
    level: level || "mixed",
    questions,
    totalMarks,
    sections: [
      { name: "A", label: "Multiple choice", marks: sectionA.reduce((sum, question) => sum + question.marks, 0), count: sectionA.length },
      { name: "B", label: "Short answer", marks: shortAnswers.reduce((sum, question) => sum + question.marks, 0), count: shortAnswers.length },
      { name: "C", label: "Long answer", marks: longAnswers.reduce((sum, question) => sum + question.marks, 0), count: longAnswers.length },
    ].filter((section) => section.count > 0),
    instructions: "Answer all questions. Show working for sections B and C: method marks are awarded before the final answer.",
    createdAt: new Date().toISOString(),
  };
}

export async function saveQuestionPaper(identity, paper) {
  return mutate((data) => {
    const store = teacherStore(data);
    const record = { ...paper, collegeId: identity.collegeId, userId: identity.userId };
    store.papers.unshift(record);
    store.papers.length = Math.min(store.papers.length, 200);
    return record;
  });
}

export async function listQuestionPapers(identity, { limit = 50 } = {}) {
  return read((data) => (data.teacher?.papers || [])
    .filter((paper) => paper.collegeId === identity.collegeId && paper.userId === identity.userId)
    .slice(0, limit));
}

export async function getQuestionPaper(identity, id) {
  return read((data) => (data.teacher?.papers || []).find((paper) => paper.id === id && paper.collegeId === identity.collegeId) || null);
}

function normalizeAnswer(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[^a-z0-9./-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function numericValue(value) {
  const match = String(value ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

// Grading is explicit about its confidence: exact matches and numbers are marked,
// keyword overlap is marked, and anything else is returned as "needs review" rather
// than silently awarded or penalised.
export function gradeResponse(question, response) {
  const expected = String(question.answer || "");
  const given = String(response ?? "");
  if (!given.trim()) return { verdict: "blank", awarded: 0, feedback: "No answer given." };

  if (question.type === "mcq") {
    const letters = ["a", "b", "c", "d"];
    const givenLetter = normalizeAnswer(given);
    const optionIndex = question.options?.findIndex((option) => normalizeAnswer(option) === givenLetter);
    const letterIndex = letters.indexOf(givenLetter);
    const chosen = optionIndex >= 0 ? question.options[optionIndex] : letterIndex >= 0 ? question.options?.[letterIndex] : given;
    const correct = normalizeAnswer(chosen) === normalizeAnswer(expected);
    return {
      verdict: correct ? "correct" : "incorrect",
      awarded: correct ? question.marks : 0,
      feedback: correct ? question.explanation || "Correct." : `Expected: ${expected}. ${question.explanation || ""}`.trim(),
    };
  }

  const expectedNumber = numericValue(expected);
  const givenNumber = numericValue(given);
  const expectedHasNumber = expectedNumber !== null && /\d/.test(expected);
  if (expectedHasNumber && givenNumber !== null) {
    const tolerance = Math.max(Math.abs(expectedNumber) * 1e-6, 1e-9);
    const correct = Math.abs(givenNumber - expectedNumber) <= tolerance;
    return {
      verdict: correct ? "correct" : "incorrect",
      awarded: correct ? question.marks : 0,
      feedback: correct ? "Numerically correct." : `Expected ${expectedNumber}. ${question.explanation || ""}`.trim(),
    };
  }

  const keywords = [...new Set(normalizeAnswer(expected).split(" ").filter((word) => word.length > 4))];
  const givenText = normalizeAnswer(given);
  const hits = keywords.filter((word) => givenText.includes(word));
  const coverage = keywords.length ? hits.length / keywords.length : 0;
  if (coverage >= 0.6) {
    return { verdict: "correct", awarded: question.marks, feedback: `Matched ${hits.length} of ${keywords.length} key ideas.` };
  }
  if (coverage >= 0.3) {
    const partial = Math.round(question.marks * coverage);
    return { verdict: "partial", awarded: partial, feedback: `Partially correct: matched ${hits.join(", ") || "none"}. Expected: ${expected}` };
  }
  return { verdict: "needs-review", awarded: 0, feedback: `A teacher should review this. Expected: ${expected}` };
}

export function evaluateSubmission({ paper, responses = {} }) {
  if (!paper || !Array.isArray(paper.questions)) {
    const error = new Error("Open a saved question paper before submitting answers.");
    error.statusCode = 400;
    throw error;
  }
  const items = paper.questions.map((question) => {
    const response = responses[question.number] ?? responses[String(question.number)] ?? "";
    const result = gradeResponse(question, response);
    return {
      number: question.number,
      type: question.type,
      marks: question.marks,
      prompt: question.prompt,
      response: String(response),
      ...result,
    };
  });
  const awarded = items.reduce((sum, item) => sum + item.awarded, 0);
  const total = paper.totalMarks || items.reduce((sum, item) => sum + item.marks, 0);
  const review = items.filter((item) => item.verdict === "needs-review").length;
  return {
    id: `evaluation-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    paperId: paper.id,
    paperTitle: paper.title,
    awarded,
    total,
    percentage: total ? Math.round((awarded / total) * 100) : 0,
    needsReview: review,
    items,
    createdAt: new Date().toISOString(),
  };
}

export async function saveEvaluation(identity, evaluation) {
  return mutate((data) => {
    const store = teacherStore(data);
    const record = { ...evaluation, collegeId: identity.collegeId, userId: identity.userId };
    store.evaluations.unshift(record);
    store.evaluations.length = Math.min(store.evaluations.length, 300);
    return record;
  });
}

export async function listEvaluations(identity, { limit = 50 } = {}) {
  return read((data) => (data.teacher?.evaluations || [])
    .filter((evaluation) => evaluation.collegeId === identity.collegeId && evaluation.userId === identity.userId)
    .slice(0, limit));
}

export function buildAssignment({ subject, topic, dueDate, tasks = [] }) {
  const subjectId = requireSubject(subject);
  const entry = entryFor(subjectId, topic);
  const derived = tasks.length ? tasks : [
    ...(entry.checks || []).slice(0, 2),
    entry.worked ? `Solve and show every step: ${entry.worked.problem}` : `Write the method for ${entry.title} from memory.`,
  ];
  return {
    id: `assignment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "assignment",
    title: `${entry.title} assignment`,
    subject: subjectId,
    topic: entry.topic || topic,
    dueDate: dueDate || null,
    tasks: derived.map((task, index) => ({ number: index + 1, task, marks: index === derived.length - 1 ? 5 : 3 })),
    rubric: [
      "Method shown at every step (half the marks).",
      "Correct final answer with units (half the marks).",
      "One sentence explaining why the method applies.",
    ],
    sources: entry.sources || [],
    createdAt: new Date().toISOString(),
  };
}

export async function saveAssignment(identity, assignment) {
  return mutate((data) => {
    const store = teacherStore(data);
    const record = { ...assignment, collegeId: identity.collegeId, userId: identity.userId };
    store.assignments.unshift(record);
    store.assignments.length = Math.min(store.assignments.length, 200);
    return record;
  });
}

export async function listAssignments(identity, { limit = 50 } = {}) {
  return read((data) => (data.teacher?.assignments || [])
    .filter((assignment) => assignment.collegeId === identity.collegeId && assignment.userId === identity.userId)
    .slice(0, limit));
}

function accuracyFor(entries) {
  const correct = entries.reduce((sum, entry) => sum + (entry.correct || 0), 0);
  const total = entries.reduce((sum, entry) => sum + (entry.total || 1), 0);
  return total ? Math.round((correct / total) * 100) : null;
}

export async function classReport(identity, { studentIds = [], days = 30 } = {}) {
  const cutoff = Date.now() - Math.max(1, Math.min(Number(days) || 30, 365)) * 24 * 60 * 60 * 1000;
  const progress = await read((data) => (data.progress || [])
    .filter((entry) => entry.collegeId === identity.collegeId && new Date(entry.at || 0).getTime() >= cutoff)
    .filter((entry) => studentIds.length === 0 || studentIds.includes(entry.userId)));

  const byStudent = new Map();
  for (const entry of progress) {
    if (!byStudent.has(entry.userId)) byStudent.set(entry.userId, []);
    byStudent.get(entry.userId).push(entry);
  }

  const students = [...byStudent.entries()].map(([userId, entries]) => {
    const topics = new Map();
    for (const entry of entries) {
      const key = `${entry.subject}/${entry.topic}`;
      if (!topics.has(key)) topics.set(key, []);
      topics.get(key).push(entry);
    }
    const weakTopics = [...topics.entries()]
      .map(([key, topicEntries]) => ({ key, accuracy: accuracyFor(topicEntries), attempts: topicEntries.length }))
      .filter((topic) => topic.accuracy !== null && topic.accuracy < 60)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3);
    return {
      userId,
      attempts: entries.length,
      accuracy: accuracyFor(entries),
      activeDays: new Set(entries.map((entry) => String(entry.at || "").slice(0, 10))).size,
      weakTopics,
    };
  }).sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100));

  const attempts = progress.length;
  const accuracy = accuracyFor(progress);
  const coverage = new Set(progress.map((entry) => `${entry.subject}/${entry.topic}`)).size;
  return {
    classId: null,
    windowDays: days,
    generatedAt: new Date().toISOString(),
    summary: {
      students: students.length,
      attempts,
      accuracy,
      topicsPractised: coverage,
      studentsBelowSixty: students.filter((student) => (student.accuracy ?? 100) < 60).length,
    },
    students,
    recommendations: students.slice(0, 3).map((student) => (
      student.weakTopics.length
        ? `Set ${student.userId} a short retrieval quiz on ${student.weakTopics[0].key} (${student.weakTopics[0].accuracy}% accuracy).`
        : `${student.userId} has no weak topic in this window; move them to harder questions.`
    )),
  };
}

export function paperForEvaluation(identity, paperId) {
  return read((data) => (data.teacher?.papers || []).find((paper) => paper.id === paperId && paper.collegeId === identity.collegeId) || null);
}

export { findItem, KNOWLEDGE };
