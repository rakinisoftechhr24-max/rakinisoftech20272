import { randomUUID } from "node:crypto";
import { aiConfig, providerSummary, llmConfigured } from "./ai/config.js";
import { configuredSync, loadSettings, providerDirectory, probeProvider, saveSettings, synthesise, speechProviderStatus, voiceCoverage, voiceFor, warmCache } from "./ai/model/index.js";
import {
  accessFor,
  setAllocation,
  allTeachers,
  assertSubjectAllowed,
  assertTeacherAllowed,
  clearAllocation,
  listAllocations,
  saveIndependentChoices,
  seedIfEmpty,
  subjectCatalog,
  visibleCatalog,
} from "./ai/access.js";
import { agentCatalog } from "./ai/agents.js";
import { LEVELS, LANGUAGES, MODES, SUBJECTS } from "./ai/taxonomy.js";
import { classify } from "./ai/classifier.js";
import { understandQuestion, applyUnderstanding } from "./ai/model/understand.js";
import { answerOnce, streamAnswer } from "./ai/engine.js";
import { knowledgeTitles } from "./ai/knowledge.js";
import { mathCapabilities, runMath } from "./ai/tools/math.js";
import { ADVANCED_OPERATIONS, runAdvanced } from "./ai/tools/advanced.js";
import { checkUnits, convertUnits, unitCatalog } from "./ai/tools/units.js";
import { verifyCode } from "./ai/tools/code.js";
import { verificationOf } from "./ai/verify.js";
import { buildDiagram } from "./ai/diagrams.js";
import { languageCatalog } from "./codeRunner.js";
import { bankSize, quizItems, findItem } from "./ai/quizBank.js";
import { deleteDocument, documentCount, documentStats, getDocument, ingestDocument, listDocuments } from "./ai/rag.js";
import { extractDocument } from "./ai/extractors/index.js";
import { audioTranscriptionAvailable, transcribeAudio } from "./ai/extractors/audio.js";
import { mutate, read, storeBackend } from "./ai/store.js";
import { defaultProfile, sanitizeProfilePatch } from "./ai/adaptive.js";
import { LANGS } from "./ai/lang/catalog.js";
import { registerAdminRoutes } from "./aiAdminRoutes.js";
import { supportMatrix, quizBodyIn, feedbackIn } from "./ai/lang/teaching.js";
import { pickLanguage } from "./ai/lang/pick.js";
import {
  buildAssignment,
  buildLessonPlan,
  buildQuestionPaper,
  classReport,
  deleteLessonPlan,
  evaluateSubmission,
  listAssignments,
  listEvaluations,
  listLessonPlans,
  listQuestionPapers,
  paperForEvaluation,
  saveAssignment,
  saveEvaluation,
  saveLessonPlan,
  saveQuestionPaper,
} from "./ai/teacher.js";
import {
  SECURITY_MATRIX,
  capabilitiesFor,
  createUserLimiter,
  deleteUserData,
  exportUserData,
  listAudit,
  recordAudit,
  requireCapability,
} from "./ai/security.js";

const userLimiter = createUserLimiter({ limit: aiConfig.userRateLimit, windowMs: 60 * 60 * 1000 });

// The global limiter protects the server; this one protects a class from one student
// using the whole hourly model budget.
function guard(identity, capability) {
  requireCapability(identity, capability);
  const quota = userLimiter.check(identity);
  if (!quota.allowed) {
    const error = new Error("You have reached the hourly AI limit for your account. Try again later.");
    error.statusCode = 429;
    throw error;
  }
}

function route(handler) {
  return async (req, res) => {
    try {
      const identity = await req.aiIdentity();
      const payload = await handler(identity, req);
      return res.json(payload);
    } catch (error) {
      const payload = { error: error.message || "The AI request failed." };
      if (error.code) payload.code = error.code;
      if (error.fallback) payload.fallback = error.fallback;
      if (error.attempts) payload.attempts = error.attempts;
      if (error.details) payload.details = error.details;
      return res.status(error.statusCode || 500).json(payload);
    }
  };
}

function profileKey(identity) {
  return `${identity.collegeId}:${identity.userId}`;
}

function conversationSummary(conversation) {
  return {
    id: conversation.id,
    title: conversation.title,
    subject: conversation.subject,
    updatedAt: conversation.updatedAt,
    messages: conversation.messages.length,
  };
}

async function loadProfile(identity) {
  return read((data) => data.profiles[profileKey(identity)] || null);
}

async function saveProfile(identity, patch) {
  return mutate((data) => {
    const key = profileKey(identity);
    const next = sanitizeProfilePatch(patch, data.profiles[key] || defaultProfile());
    data.profiles[key] = next;
    return next;
  });
}

function attemptHistory(entries) {
  return entries.slice(-12).reverse().map((entry) => ({
    subject: entry.subject,
    topic: entry.topic,
    correct: entry.correct,
    total: entry.total || 1,
    at: entry.at,
  }));
}

function progressSummary(entries) {
  const bySubject = new Map();
  for (const entry of entries) {
    const key = entry.subject;
    const bucket = bySubject.get(key) || { subject: key, answered: 0, correct: 0, topics: new Map() };
    bucket.answered += entry.total || 1;
    bucket.correct += entry.correct || 0;
    const topic = entry.topic || "general";
    const topicBucket = bucket.topics.get(topic) || { topic, answered: 0, correct: 0 };
    topicBucket.answered += entry.total || 1;
    topicBucket.correct += entry.correct || 0;
    bucket.topics.set(topic, topicBucket);
    bySubject.set(key, bucket);
  }
  const subjects = [...bySubject.values()].map((bucket) => ({
    subject: bucket.subject,
    answered: bucket.answered,
    correct: bucket.correct,
    accuracy: bucket.answered ? Number((bucket.correct / bucket.answered).toFixed(2)) : null,
    topics: [...bucket.topics.values()].map((topic) => ({
      ...topic,
      accuracy: topic.answered ? Number((topic.correct / topic.answered).toFixed(2)) : null,
    })),
  }));
  const weak = subjects.flatMap((subject) => subject.topics.filter((topic) => topic.accuracy !== null && topic.accuracy < 0.6).map((topic) => topic.topic));
  const strong = subjects.flatMap((subject) => subject.topics.filter((topic) => topic.accuracy !== null && topic.accuracy >= 0.8).map((topic) => topic.topic));
  return { subjects, weakTopics: [...new Set(weak)], strongTopics: [...new Set(strong)] };
}

function gradingPayload(attempt) {
  return {
    id: attempt.id,
    status: attempt.status,
    score: attempt.score,
    total: attempt.total,
    percentage: attempt.percentage,
    gradedAt: attempt.gradedAt,
    questions: attempt.items.map((item) => {
      const graded = attempt.results?.find((result) => result.itemId === item.itemId);
      return {
        itemId: item.itemId,
        prompt: item.prompt,
        options: item.options,
        answer: graded?.given || null,
        correct: graded?.correct ?? null,
        awarded: graded?.awarded ?? null,
        expected: attempt.status === "graded" ? graded?.expected : undefined,
        explanation: attempt.status === "graded" ? graded?.explanation : undefined,
        override: graded?.override || null,
      };
    }),
  };
}

export function registerAiRoutes(app, { resolveIdentity, rateLimit }) {
  // Seeding is idempotent: it only writes when no allocation table exists yet.
  mutate((data) => seedIfEmpty(data)).catch(() => {});
  warmCache().catch(() => {});
  // Registered before the identity middleware: probes must answer without a session.
  app.get("/api/ai/health", async (_req, res) => {
    res.json({
      ok: true,
      provider: await llmConfigured() ? "configured" : "offline-notes",
      math: (await mathCapabilities()).available ? "sympy" : "unavailable",
    });
  });

  app.use("/api/ai", (req, _res, next) => {
    req.aiIdentity = () => resolveIdentity(req);
    next();
  }, rateLimit);

  registerAdminRoutes(app, { route });

  app.get("/api/ai/status", route(async (identity) => {
    const math = await mathCapabilities();
    const [documents, profile, provider, access] = await Promise.all([
      documentCount(identity),
      loadProfile(identity),
      providerSummary(),
      accessFor(identity, await loadProfile(identity)),
    ]);
    return {
      ...provider,
      access,
      storage: storeBackend(),
      agents: agentCatalog().length,
      subjects: SUBJECTS.length,
      knowledgeEntries: knowledgeTitles().length,
      quizItems: bankSize(),
      documents,
      math,
      profile,
      modes: MODES,
      levels: LEVELS,
      languages: LANGUAGES,
      teachingLanguages: LANGS.map(({ id, label, native, script, locale }) => ({ id, label, native, script, locale })),
    };
  }));

  // What each of the nine teaching languages actually supports: curated items, term
  // coverage, and whether voice is a browser feature or a configured model.
  app.get("/api/ai/languages", route(async (identity) => {
    const profile = await loadProfile(identity);
    return {
      languages: supportMatrix({ transcription: audioTranscriptionAvailable() }),
      preferredLanguage: profile?.preferredLanguage || "en",
      voiceLanguage: profile?.voiceLanguage || profile?.preferredLanguage || "en",
      proficiency: profile?.languageProficiency || "comfortable",
    };
  }));

  app.post("/api/ai/language/detect", route(async (_identity, req) => {
    const question = String(req.body?.question || "").slice(0, aiConfig.maxQuestionChars);
    if (!question.trim()) {
      const error = new Error("A question is required.");
      error.statusCode = 400;
      throw error;
    }
    const picked = pickLanguage(question);
    return { detected: picked.language, ...picked };
  }));

  // The menu a student is allowed to see: their subjects, the teachers for each,
  // and whether they may change that list themselves.
  app.get("/api/ai/agents", route(async (identity) => {
    const profile = await loadProfile(identity);
    const access = await accessFor(identity, profile);
    const subjects = visibleCatalog(access);
    const visibleIds = new Set(subjects.flatMap((subject) => subject.teachers.map((teacher) => teacher.id)));
    return {
      agents: agentCatalog().filter((agent) => visibleIds.has(agent.id)),
      allAgents: agentCatalog(),
      teachers: allTeachers().filter((teacher) => visibleIds.has(teacher.id)),
      teachingLanguages: LANGS.map(({ id, label, native }) => ({ id, label, native })),
      subjects,
      modes: MODES,
      levels: LEVELS,
      languages: LANGUAGES,
      access,
    };
  }));

  app.get("/api/ai/access", route(async (identity) => {
    guard(identity, "ai.access.read");
    const profile = await loadProfile(identity);
    const access = await accessFor(identity, profile);
    return {
      access,
      subjects: visibleCatalog(access),
      catalog: identity.role === "student" ? undefined : subjectCatalog(),
    };
  }));

  // Independent students curate their own subjects and teachers. College-managed
  // students are refused here, because that decision belongs to their college.
  app.put("/api/ai/access", route(async (identity, req) => {
    guard(identity, "ai.access.write");
    const profile = await loadProfile(identity);
    const access = await accessFor(identity, profile);
    const choices = await saveIndependentChoices(identity, req.body || {});
    const saved = await saveProfile(identity, choices);
    const refreshed = await accessFor(identity, saved);
    await recordAudit(identity, "subjects_chosen", choices.subjects.join(", "), { teachers: choices.teachers.join(",") });
    return {
      profile: saved,
      access: refreshed,
      subjects: visibleCatalog(refreshed),
      previousMode: access.mode,
    };
  }));

  app.get("/api/ai/voices", route(async (identity) => {
    guard(identity, "ai.voice");
    const profile = await loadProfile(identity);
    const language = String(profile?.voiceLanguage || profile?.preferredLanguage || "en").toLowerCase();
    return {
      providers: speechProviderStatus(),
      coverage: voiceCoverage(),
      teachers: agentCatalog().map((agent) => ({
        id: agent.id,
        name: agent.name,
        profile: voiceFor("edge", language, agent.id) || null,
      })),
      languages: LANGS.map(({ id, label, native, locale }) => ({ id, label, native, locale })),
      disclosure: "Every voice in Rakini AI is generated by a speech model (synthetic). It is never a recording of a real human teacher.",
    };
  }));

  app.post("/api/ai/classify", route(async (_identity, req) => {
    const question = String(req.body?.question || "").slice(0, aiConfig.maxQuestionChars);
    if (!question.trim()) {
      const error = new Error("A question is required.");
      error.statusCode = 400;
      throw error;
    }
    const base = classify(question, { level: req.body?.level, language: req.body?.language });
    const understood = await understandQuestion(question, { level: req.body?.level });
    return { plan: applyUnderstanding(base, understood) };
  }));

// Access travels with the answer so the UI can explain itself: which list applied,
// and whether a free-form question landed outside it. A student who picks a
// subject outright is refused earlier; a one-off question is answered and flagged,
// because refusing "what is a hash table" helps nobody.
function routedNote(picked, meta) {
  return `${picked.name} was selected, but this question is ${meta?.subjectName || "another subject"}, so ${meta?.teacher?.name || meta?.subjectName || "another teacher"} answered it.`;
}

// The engine can hand the question to another teacher — from the keywords when no
// model is connected, or from the model's own reading — so the note follows the
// teacher who actually answered, not the one the request asked for.
function rerouteNote(picked, meta) {
  if (!picked || !meta?.teacher || meta.teacher.id === picked.id) return null;
  return routedNote(picked, meta);
}

// Out of scope is about the subject that was actually answered: a question handed
// to a teacher the college never allocated is flagged whether or not the student
// had picked a teacher beforehand.
function accessMeta(access, meta) {
  const outOfScope = Boolean(meta?.subject) && meta.subject !== "general" && !access.subjects.includes(meta.subject);
  return { mode: access.mode, subjects: access.subjects, outOfScope, outsideSubject: outOfScope ? meta.subjectName || meta.subject : "" };
}

  app.post("/api/ai/chat", async (req, res) => {
    let identity;
    try {
      identity = await req.aiIdentity();
    } catch (error) {
      return res.status(error.statusCode || 401).json({ error: error.message || "Sign in to continue." });
    }

    try {
      guard(identity, "ai.chat");
    } catch (error) {
      return res.status(error.statusCode || 403).json({ error: error.message });
    }

    const question = String(req.body?.question || "").trim().slice(0, aiConfig.maxQuestionChars);
    if (!question) return res.status(400).json({ error: "A question is required." });
    const mode = MODES.some((entry) => entry.id === req.body?.mode) ? req.body.mode : "step-by-step";
    const profile = await loadProfile(identity);

    // Permission is decided here, per request. A student may only reach a teacher
    // their college allocated (or, if independent, one they chose themselves).
    let access;
    let teacher = null;
    let picked = null;
    try {
      access = await accessFor(identity, profile);
      picked = assertTeacherAllowed(access, req.body?.agentId);
      if (!picked && req.body?.subject) assertSubjectAllowed(access, req.body.subject);
    } catch (error) {
      return res.status(error.statusCode || 403).json({
        error: error.message,
        code: error.code || "access_denied",
        details: error.details || null,
      });
    }
    // A picked teacher keeps the answer when the question is theirs or is general;
    // when the student asks another subject, the router sends it to that subject's
    // teacher instead of forcing the wrong persona onto the answer. Without a model
    // this is decided here from the keywords; with one, the engine asks the model
    // and reports the switch through meta.teacher, so the persona still follows the
    // question but the reading of the question comes from the model.
    teacher = picked;
    if (picked && !configuredSync()) {
      const plan = classify(question, { level: profile?.level, language: req.body?.language });
      const covers = (picked.subjects || []).includes(plan.subject);
      if (plan.subject && plan.subject !== "general" && !covers) teacher = null;
    }
    const provider = await providerSummary();

    if (req.body?.stream === false) {
      try {
        const { answer, meta } = await answerOnce({ question, identity, mode, language: req.body?.language, profile, teacher });
        if (meta) {
          meta.access = accessMeta(access, meta);
          const note = rerouteNote(picked, meta);
          if (note) meta.teacherNote = note;
        }
        const conversationId = await appendConversation(identity, req.body?.conversationId, question, answer, meta);
        return res.json({ answer, meta, conversationId });
      } catch (error) {
        return res.status(error.statusCode || 500).json({ error: error.message || "The AI request failed." });
      }
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    let answer = "";
    let meta = null;
    try {
      for await (const event of streamAnswer({ question, identity, mode, language: req.body?.language, profile, teacher })) {
        if (event.type === "token") {
          answer += event.value;
          send({ type: "token", value: event.value });
        }
        if (event.type === "done") {
          meta = event.meta;
          if (meta) {
            meta.access = accessMeta(access, meta);
            const note = rerouteNote(picked, meta);
            if (note) meta.teacherNote = note;
          }
          const conversationId = await appendConversation(identity, req.body?.conversationId, question, answer, meta);
          send({ type: "done", meta, conversationId });
        }
      }
    } catch (error) {
      send({ type: "error", error: error.message || "The AI request failed." });
    } finally {
      res.end();
    }
  });

  app.get("/api/ai/conversations", route(async (identity) => read((data) => data.conversations
    .filter((conversation) => conversation.collegeId === identity.collegeId && conversation.userId === identity.userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(conversationSummary))));

  app.get("/api/ai/conversations/:id", route(async (identity, req) => read((data) => {
    const conversation = data.conversations.find((entry) => entry.id === req.params.id
      && entry.collegeId === identity.collegeId && entry.userId === identity.userId);
    if (!conversation) {
      const error = new Error("Conversation not found.");
      error.statusCode = 404;
      throw error;
    }
    return conversation;
  })));

  app.delete("/api/ai/conversations/:id", route(async (identity, req) => mutate((data) => {
    const index = data.conversations.findIndex((entry) => entry.id === req.params.id
      && entry.collegeId === identity.collegeId && entry.userId === identity.userId);
    if (index === -1) {
      const error = new Error("Conversation not found.");
      error.statusCode = 404;
      throw error;
    }
    data.conversations.splice(index, 1);
    return { deleted: req.params.id };
  })));

  app.get("/api/ai/documents", route(async (identity) => ({ documents: await listDocuments(identity) })));

  app.post("/api/ai/documents", route(async (identity, req) => {
    guard(identity, "ai.documents.write");
    const title = String(req.body?.title || "").slice(0, 200);
    const filename = String(req.body?.filename || "").slice(0, 200);
    const mimeType = String(req.body?.mimeType || "").slice(0, 120);
    const metadata = req.body?.metadata && typeof req.body.metadata === "object" ? req.body.metadata : {};
    let pages = Array.isArray(req.body?.pages)
      ? req.body.pages.map((page, index) => ({ number: Number(page.number) || index + 1, text: String(page.text || ""), heading: page.heading ? String(page.heading).slice(0, 160) : null }))
      : null;
    let sourceType = "text";
    let extraction = null;

    const uploads = [
      ["pdfBase64", "pdf"],
      ["docxBase64", "docx"],
      ["pptxBase64", "pptx"],
      ["imageBase64", "image"],
      ["audioBase64", "audio"],
    ];
    const upload = uploads.find(([field]) => typeof req.body?.[field] === "string" && req.body[field].length > 0);

    if (!pages && upload) {
      const [field, kind] = upload;
      const buffer = Buffer.from(req.body[field], "base64");
      const limitMb = aiConfig.maxUploadMb[kind] || 5;
      if (buffer.byteLength > limitMb * 1024 * 1024) {
        const error = new Error(`${kind.toUpperCase()} uploads are limited to ${limitMb} MB.`);
        error.statusCode = 413;
        throw error;
      }
      extraction = await extractDocument({ buffer, sourceType: kind, filename, mimeType });
      pages = extraction.pages;
      sourceType = extraction.sourceType;
    }
    if (!pages && typeof req.body?.text === "string") {
      extraction = await extractDocument({ text: req.body.text, sourceType: req.body?.sourceType, filename, mimeType });
      pages = extraction.pages;
      sourceType = extraction.sourceType;
    }
    if (!pages || pages.length === 0) {
      const error = new Error("Send text, pages, a PDF, DOCX, PPTX, image or audio file to ingest.");
      error.statusCode = 400;
      throw error;
    }
    const document = await ingestDocument({
      collegeId: identity.collegeId,
      userId: identity.userId,
      title: title || filename || "Untitled document",
      sourceType,
      pages,
      shared: Boolean(req.body?.shared) && (identity.role === "teacher" || identity.role === "admin"),
      metadata: { ...metadata, ...(extraction?.metadata || {}) },
    });
    return { document };
  }));

  app.get("/api/ai/documents/:id", route(async (identity, req) => {
    const document = await getDocument(identity, req.params.id);
    if (!document) {
      const error = new Error("Document not found.");
      error.statusCode = 404;
      throw error;
    }
    return { document };
  }));

  app.get("/api/ai/stats", route(async (identity) => ({
    ...(await documentStats(identity)),
    transcription: audioTranscriptionAvailable() ? "provider" : "browser-only",
  })));

  app.delete("/api/ai/documents/:id", route(async (identity, req) => deleteDocument(identity, req.params.id)));

  app.get("/api/ai/tools", route(async () => ({
    math: ["simplify", "expand", "factor", "derivative", "integrate", "solve", "evaluate", "limit", "verify"],
    advanced: ADVANCED_OPERATIONS,
    units: unitCatalog(),
    code: languageCatalog(),
  })));

  // One entry point for every verifier, so teachers and tests can check a claim
  // without going through a full chat turn. The `check` verdict comes from the
  // same policy the answer panel uses.
  app.post("/api/ai/verify", route(async (identity, req) => {
    guard(identity, "ai.verify");
    const kind = String(req.body?.kind || "math");
    if (kind === "units") {
      if (req.body?.convert) {
        const result = convertUnits(req.body.convert);
        return { kind, result, check: verificationOf("units", { ...result, consistent: result.ok }) };
      }
      const result = checkUnits(req.body?.left, req.body?.right);
      return { kind, result, check: verificationOf("units", result) };
    }
    if (kind === "code") {
      const result = await verifyCode(req.body || {});
      return { kind, result, check: verificationOf("code", result) };
    }
    if (kind === "advanced") {
      const result = await runAdvanced(req.body || {});
      return { kind, result, check: verificationOf("advanced", result) };
    }
    const result = await runMath(req.body || {});
    return { kind: "math", result, check: verificationOf("mathematics", result) };
  }));

  app.post("/api/ai/diagram", route(async (identity, req) => {
    guard(identity, "ai.diagram");
    return { diagram: await buildDiagram(req.body || {}) };
  }));

  app.post("/api/ai/speech", route(async (identity, req) => {
    guard(identity, "ai.voice");
    if (!audioTranscriptionAvailable()) {
      const error = new Error("Speech transcription is not configured on this server. Type your question instead.");
      error.statusCode = 503;
      throw error;
    }
    const audioBase64 = String(req.body?.audioBase64 || "");
    if (!audioBase64) {
      const error = new Error("Send audioBase64 to transcribe.");
      error.statusCode = 400;
      throw error;
    }
    const buffer = Buffer.from(audioBase64, "base64");
    if (buffer.byteLength > (aiConfig.maxUploadMb.audio || 5) * 1024 * 1024) {
      const error = new Error("That recording is too long. Keep it under a minute.");
      error.statusCode = 413;
      throw error;
    }
    const result = await transcribeAudio(buffer, {
      filename: String(req.body?.filename || "question.webm"),
      mimeType: String(req.body?.mimeType || "audio/webm"),
      language: typeof req.body?.language === "string" ? req.body.language : undefined,
    });
    return { text: String(result?.text || "").trim(), provider: "whisper" };
  }));

  // Neural speech for the teacher's answer. The response always names the model
  // that spoke and marks the audio synthetic; a 503 with fallback:"browser" means
  // the client should use the device voice instead.
  app.post("/api/ai/tts", route(async (identity, req) => {
    guard(identity, "ai.voice");
    const text = String(req.body?.text || "").slice(0, 4000);
    if (!text.trim()) {
      const error = new Error("Send the text you want read aloud.");
      error.statusCode = 400;
      throw error;
    }
    const profile = await loadProfile(identity);
    const language = String(req.body?.language || profile?.voiceLanguage || profile?.preferredLanguage || "en").toLowerCase();
    const agentId = String(req.body?.agentId || "general");
    const speed = Number(req.body?.speed);
    const result = await synthesise({
      text,
      language,
      agentId,
      config: { timeoutMs: aiConfig.timeoutMs },
      speed: Number.isFinite(speed) ? speed : undefined,
    });
    await recordAudit(identity, "speech_generated", `${language}:${result.voice}`, { provider: result.provider, chars: result.spoken });
    return result;
  }));

  app.get("/api/ai/admin/providers", route(async (identity) => {
    guard(identity, "ai.admin.providers");
    return providerDirectory();
  }));

  app.put("/api/ai/admin/providers", route(async (identity, req) => {
    guard(identity, "ai.admin.providers");
    const saved = await saveSettings(req.body || {}, identity.userId);
    await warmCache();
    await recordAudit(identity, "model_settings_saved", saved.provider || "none", { model: saved.model || "" });
    return { saved: { provider: saved.provider, model: saved.model, fallbackProvider: saved.fallbackProvider || "" }, directory: await providerDirectory() };
  }));

  app.post("/api/ai/admin/providers/test", route(async (identity, req) => {
    guard(identity, "ai.admin.providers");
    // Keys are write-only, so an empty key field on screen means "use the stored
    // key for this provider" rather than "test with no key".
    const body = req.body || {};
    const saved = await loadSettings();
    const provider = String(body.provider || saved.provider || "");
    const fromSaved = provider === saved.provider;
    const result = await probeProvider(provider, {
      model: body.model || (fromSaved ? saved.model : ""),
      apiKey: body.apiKey && !String(body.apiKey).includes("••") ? body.apiKey : (fromSaved ? saved.apiKey : ""),
      baseUrl: body.baseUrl || (fromSaved ? saved.baseUrl : ""),
    });
    await recordAudit(identity, "model_probe", String(req.body?.provider || ""), { ok: result.ok });
    return result;
  }));

  app.get("/api/ai/admin/allocations", route(async (identity) => {
    guard(identity, "ai.admin.allocations");
    return {
      collegeId: identity.collegeId,
      allocations: await listAllocations(identity.collegeId),
      catalog: subjectCatalog(),
      teachers: allTeachers(),
    };
  }));

  app.put("/api/ai/admin/allocations/:userId", route(async (identity, req) => {
    guard(identity, "ai.admin.allocations");
    const record = await setAllocation({
      collegeId: identity.collegeId,
      userId: req.params.userId,
      subjects: req.body?.subjects,
      teachers: req.body?.teachers,
      assignedBy: identity.userId,
      note: req.body?.note,
    });
    await recordAudit(identity, "subjects_allocated", `${req.params.userId}: ${record.subjects.join(", ")}`);
    return { userId: req.params.userId, ...record };
  }));

  app.delete("/api/ai/admin/allocations/:userId", route(async (identity, req) => {
    guard(identity, "ai.admin.allocations");
    const result = await clearAllocation({ collegeId: identity.collegeId, userId: req.params.userId });
    await recordAudit(identity, "subjects_allocation_cleared", req.params.userId);
    return { userId: req.params.userId, ...result };
  }));

  app.get("/api/ai/security/matrix", route(async (identity) => ({
    role: identity.role,
    capabilities: capabilitiesFor(identity.role),
    matrix: SECURITY_MATRIX,
  })));

  app.get("/api/ai/audit", route(async (identity, req) => ({
    entries: await listAudit(identity, { limit: req.query.limit }),
  })));

  app.get("/api/ai/privacy/export", route(async (identity) => exportUserData(identity)));

  app.post("/api/ai/privacy/delete", route(async (identity, req) => (
    deleteUserData(identity, req.body?.confirmation)
  )));

  app.post("/api/ai/teacher/lesson-plan", route(async (identity, req) => {
    requireCapability(identity, "ai.teacher.tools");
    const plan = buildLessonPlan(req.body || {});
    const saved = await saveLessonPlan(identity, plan);
    await recordAudit(identity, "lesson_plan_created", saved.title, { subject: saved.subject, topic: saved.topic });
    return { plan: saved };
  }));

  app.get("/api/ai/teacher/lesson-plans", route(async (identity) => ({
    plans: await listLessonPlans(identity),
  })));

  app.delete("/api/ai/teacher/lesson-plans/:id", route(async (identity, req) => {
    requireCapability(identity, "ai.teacher.tools");
    const result = await deleteLessonPlan(identity, req.params.id);
    await recordAudit(identity, "lesson_plan_deleted", req.params.id);
    return result;
  }));

  app.post("/api/ai/teacher/question-paper", route(async (identity, req) => {
    requireCapability(identity, "ai.teacher.tools");
    const paper = buildQuestionPaper(req.body || {});
    const saved = await saveQuestionPaper(identity, paper);
    await recordAudit(identity, "question_paper_created", saved.title, { subject: saved.subject, questions: saved.questions.length });
    return { paper: saved };
  }));

  app.get("/api/ai/teacher/question-papers", route(async (identity) => ({
    papers: await listQuestionPapers(identity),
  })));

  app.post("/api/ai/teacher/assignments", route(async (identity, req) => {
    requireCapability(identity, "ai.teacher.tools");
    const assignment = buildAssignment(req.body || {});
    const saved = await saveAssignment(identity, assignment);
    await recordAudit(identity, "assignment_created", saved.title, { subject: saved.subject });
    return { assignment: saved };
  }));

  app.get("/api/ai/teacher/assignments", route(async (identity) => ({
    assignments: await listAssignments(identity),
  })));

  app.post("/api/ai/teacher/evaluate", route(async (identity, req) => {
    requireCapability(identity, "ai.teacher.grade");
    const paper = await paperForEvaluation(identity, req.body?.paperId);
    if (!paper) {
      const error = new Error("That question paper was not found.");
      error.statusCode = 404;
      throw error;
    }
    const evaluation = evaluateSubmission({ paper, responses: req.body?.responses || {} });
    const saved = await saveEvaluation(identity, evaluation);
    await recordAudit(identity, "submission_evaluated", `${saved.paperTitle}: ${saved.awarded}/${saved.total}`);
    return { evaluation: saved };
  }));

  app.get("/api/ai/teacher/evaluations", route(async (identity) => ({
    evaluations: await listEvaluations(identity),
  })));

  app.get("/api/ai/teacher/report", route(async (identity, req) => {
    requireCapability(identity, "ai.reports.class");
    const studentIds = String(req.query.studentIds || "").split(",").map((value) => value.trim()).filter(Boolean);
    const report = await classReport(identity, { studentIds, days: Number(req.query.days) || 30 });
    await recordAudit(identity, "class_report_viewed", `Class report for ${report.summary.students} students`);
    return { report };
  }));

  app.post("/api/ai/quiz", route(async (identity, req) => {
    guard(identity, "ai.quiz");
    const subject = SUBJECTS.some((entry) => entry.id === req.body?.subject) ? req.body.subject : null;
    const count = Math.max(1, Math.min(Number(req.body?.count) || 5, 12));
    const profile = await loadProfile(identity);
    const language = LANGS.some((lang) => lang.id === req.body?.language)
      ? req.body.language
      : (profile?.preferredLanguage || "en");
    const items = quizItems({ subject, topic: req.body?.topic, level: req.body?.level, count });
    const attempt = {
      id: randomUUID(),
      collegeId: identity.collegeId,
      userId: identity.userId,
      subject: subject || "mixed",
      language,
      status: "open",
      createdAt: new Date().toISOString(),
      items: items.map((item) => ({ itemId: item.id, prompt: item.prompt, options: item.options, subject: item.subject, topic: item.topic })),
      results: null,
    };
    await mutate((data) => { data.quizzes.push(attempt); });
    const quiz = {
      id: attempt.id,
      subject: attempt.subject,
      language,
      questions: attempt.items.map(({ itemId, prompt, options }) => ({ itemId, prompt, options })),
    };
    // The item bank is written in English. A non-English attempt keeps those prompts
    // and adds instructions plus a native practice question in the chosen language,
    // so the paper is usable while the limitation stays visible.
    if (language !== "en") {
      quiz.instructions = quizBodyIn(language, []).trim();
      quiz.languageNote = "Item wording is from the English bank; instructions and the practice question are in your language.";
    }
    return { quiz };
  }));

  app.post("/api/ai/quiz/:id/grade", route(async (identity, req) => {
    const answers = req.body?.answers && typeof req.body.answers === "object" ? req.body.answers : {};
    const overrides = req.body?.overrides && typeof req.body.overrides === "object" ? req.body.overrides : {};
    const canOverride = identity.role === "teacher" || identity.role === "admin";

    const graded = await mutate((data) => {
      const attempt = data.quizzes.find((entry) => entry.id === req.params.id
        && entry.collegeId === identity.collegeId && entry.userId === identity.userId);
      if (!attempt) {
        const error = new Error("Quiz not found.");
        error.statusCode = 404;
        throw error;
      }
      const results = attempt.items.map((item) => {
        const source = findItem(item.itemId);
        const given = answers[item.itemId] ?? null;
        const autoCorrect = given !== null && source ? String(given) === source.answer : false;
        const override = canOverride && overrides[item.itemId] ? overrides[item.itemId] : null;
        const awarded = override && typeof override.awarded === "boolean" ? override.awarded : autoCorrect;
        return {
          itemId: item.itemId,
          subject: item.subject,
          topic: item.topic,
          given,
          expected: source?.answer || null,
          correct: autoCorrect,
          awarded,
          explanation: source?.explanation || null,
          override: override ? { awarded, note: String(override.note || "").slice(0, 300) } : null,
        };
      });
      const total = results.length;
      const score = results.filter((result) => result.awarded).length;
      attempt.results = results;
      attempt.status = "graded";
      attempt.score = score;
      attempt.total = total;
      attempt.percentage = total ? Number(((score / total) * 100).toFixed(1)) : 0;
      attempt.gradedAt = new Date().toISOString();

      for (const result of results) {
        data.progress.push({
          collegeId: identity.collegeId,
          userId: identity.userId,
          subject: result.subject,
          topic: result.topic,
          correct: result.awarded ? 1 : 0,
          total: 1,
          kind: "quiz",
          at: attempt.gradedAt,
        });
      }
      return attempt;
    });

    const summary = progressSummary((await read((data) => data.progress)).filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId));
    if (summary.weakTopics.length || summary.strongTopics.length) {
      await saveProfile(identity, { ...(await loadProfile(identity) || {}), weakTopics: summary.weakTopics, strongTopics: summary.strongTopics });
    }
    return { result: gradingPayload(graded) };
  }));

  app.get("/api/ai/quiz/:id", route(async (identity, req) => read((data) => {
    const attempt = data.quizzes.find((entry) => entry.id === req.params.id
      && entry.collegeId === identity.collegeId && entry.userId === identity.userId);
    if (!attempt) {
      const error = new Error("Quiz not found.");
      error.statusCode = 404;
      throw error;
    }
    return { quiz: gradingPayload(attempt) };
  })));

  app.get("/api/ai/profile", route(async (identity) => {
    const [profile, progress] = await Promise.all([
      loadProfile(identity),
      read((data) => data.progress.filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId)),
    ]);
    return {
      profile: profile || defaultProfile(),
      progress: progressSummary(progress),
      history: attemptHistory(progress),
    };
  }));

  app.put("/api/ai/profile", route(async (identity, req) => ({ profile: await saveProfile(identity, req.body || {}) })));

  app.get("/api/ai/progress", route(async (identity) => {
    const entries = await read((data) => data.progress.filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId));
    return { ...progressSummary(entries), entries: entries.slice(-50) };
  }));

}

async function appendConversation(identity, conversationId, question, answer, meta) {
  return mutate((data) => {
    let conversation = conversationId
      ? data.conversations.find((entry) => entry.id === conversationId
        && entry.collegeId === identity.collegeId && entry.userId === identity.userId)
      : null;
    const now = new Date().toISOString();
    if (!conversation) {
      conversation = {
        id: randomUUID(),
        collegeId: identity.collegeId,
        userId: identity.userId,
        title: question.slice(0, 80),
        subject: meta?.subject || null,
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      data.conversations.push(conversation);
    }
    conversation.updatedAt = now;
    conversation.subject = meta?.subject || conversation.subject;
    conversation.messages.push(
      { id: randomUUID(), role: "user", content: question, at: now },
      { id: randomUUID(), role: "assistant", content: answer, meta, at: now },
    );
    return conversation.id;
  });

}
