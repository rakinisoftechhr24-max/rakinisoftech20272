import { randomUUID } from "node:crypto";
import { aiConfig, providerSummary, llmConfigured } from "./ai/config.js";
import { agentCatalog } from "./ai/agents.js";
import { LEVELS, LANGUAGES, MODES, SUBJECTS } from "./ai/taxonomy.js";
import { classify } from "./ai/classifier.js";
import { answerOnce, streamAnswer } from "./ai/engine.js";
import { knowledgeTitles } from "./ai/knowledge.js";
import { mathCapabilities } from "./ai/tools/math.js";
import { bankSize, quizItems, findItem } from "./ai/quizBank.js";
import { deleteDocument, documentCount, ingestDocument, listDocuments } from "./ai/rag.js";
import { extractPdfPages } from "./ai/pdf.js";
import { mutate, read } from "./ai/store.js";

function route(handler) {
  return async (req, res) => {
    try {
      const identity = await req.aiIdentity();
      const payload = await handler(identity, req);
      return res.json(payload);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message || "The AI request failed." });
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
    const current = data.profiles[key] || {
      level: "school",
      language: "en",
      goals: "",
      weakTopics: [],
      strongTopics: [],
      createdAt: new Date().toISOString(),
    };
    const next = {
      ...current,
      level: typeof patch.level === "string" ? patch.level : current.level,
      language: typeof patch.language === "string" ? patch.language : current.language,
      goals: typeof patch.goals === "string" ? patch.goals.slice(0, 500) : current.goals,
      updatedAt: new Date().toISOString(),
    };
    data.profiles[key] = next;
    return next;
  });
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
  // Registered before the identity middleware: probes must answer without a session.
  app.get("/api/ai/health", async (_req, res) => {
    res.json({
      ok: true,
      provider: llmConfigured() ? "configured" : "offline-notes",
      math: (await mathCapabilities()).available ? "sympy" : "unavailable",
    });
  });

  app.use("/api/ai", (req, _res, next) => {
    req.aiIdentity = () => resolveIdentity(req);
    next();
  }, rateLimit);

  app.get("/api/ai/status", route(async (identity) => {
    const math = await mathCapabilities();
    const [documents, profile] = await Promise.all([documentCount(identity), loadProfile(identity)]);
    return {
      ...providerSummary(),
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
    };
  }));

  app.get("/api/ai/agents", route(async () => ({
    agents: agentCatalog(),
    subjects: SUBJECTS.map(({ id, name, agent, topics }) => ({ id, name, agent, topics: topics.map(({ id: topicId, name: topicName }) => ({ id: topicId, name: topicName })) })),
    modes: MODES,
    levels: LEVELS,
    languages: LANGUAGES,
  })));

  app.post("/api/ai/classify", route(async (_identity, req) => {
    const question = String(req.body?.question || "").slice(0, aiConfig.maxQuestionChars);
    if (!question.trim()) {
      const error = new Error("A question is required.");
      error.statusCode = 400;
      throw error;
    }
    return { plan: classify(question, { level: req.body?.level, language: req.body?.language }) };
  }));

  app.post("/api/ai/chat", async (req, res) => {
    let identity;
    try {
      identity = await req.aiIdentity();
    } catch (error) {
      return res.status(error.statusCode || 401).json({ error: error.message || "Sign in to continue." });
    }

    const question = String(req.body?.question || "").trim().slice(0, aiConfig.maxQuestionChars);
    if (!question) return res.status(400).json({ error: "A question is required." });
    const mode = MODES.some((entry) => entry.id === req.body?.mode) ? req.body.mode : "step-by-step";
    const profile = await loadProfile(identity);

    if (req.body?.stream === false) {
      try {
        const { answer, meta } = await answerOnce({ question, identity, mode, language: req.body?.language, profile });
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
      for await (const event of streamAnswer({ question, identity, mode, language: req.body?.language, profile })) {
        if (event.type === "token") {
          answer += event.value;
          send({ type: "token", value: event.value });
        }
        if (event.type === "done") {
          meta = event.meta;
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
    const title = String(req.body?.title || "").slice(0, 200);
    let pages = Array.isArray(req.body?.pages)
      ? req.body.pages.map((page, index) => ({ number: Number(page.number) || index + 1, text: String(page.text || "") }))
      : null;
    let sourceType = "text";

    if (!pages && typeof req.body?.pdfBase64 === "string") {
      const buffer = Buffer.from(req.body.pdfBase64, "base64");
      if (buffer.byteLength > 5 * 1024 * 1024) {
        const error = new Error("PDF uploads are limited to 5 MB.");
        error.statusCode = 413;
        throw error;
      }
      pages = await extractPdfPages(buffer);
      sourceType = "pdf";
    }
    if (!pages && typeof req.body?.text === "string") {
      pages = [{ number: 1, text: req.body.text }];
    }
    if (req.body?.docxBase64 || req.body?.pptxBase64) {
      const error = new Error("DOCX and PPTX extraction is not enabled yet. Export to PDF or paste the text.");
      error.statusCode = 415;
      throw error;
    }
    if (!pages || pages.length === 0) {
      const error = new Error("Send text, pages or a PDF to ingest.");
      error.statusCode = 400;
      throw error;
    }
    const document = await ingestDocument({
      collegeId: identity.collegeId,
      userId: identity.userId,
      title: title || "Untitled document",
      sourceType,
      pages,
      shared: Boolean(req.body?.shared),
    });
    return { document };
  }));

  app.delete("/api/ai/documents/:id", route(async (identity, req) => deleteDocument(identity, req.params.id)));

  app.post("/api/ai/quiz", route(async (identity, req) => {
    const subject = SUBJECTS.some((entry) => entry.id === req.body?.subject) ? req.body.subject : null;
    const count = Math.max(1, Math.min(Number(req.body?.count) || 5, 12));
    const items = quizItems({ subject, topic: req.body?.topic, level: req.body?.level, count });
    const attempt = {
      id: randomUUID(),
      collegeId: identity.collegeId,
      userId: identity.userId,
      subject: subject || "mixed",
      status: "open",
      createdAt: new Date().toISOString(),
      items: items.map((item) => ({ itemId: item.id, prompt: item.prompt, options: item.options, subject: item.subject, topic: item.topic })),
      results: null,
    };
    await mutate((data) => { data.quizzes.push(attempt); });
    return { quiz: { id: attempt.id, subject: attempt.subject, questions: attempt.items.map(({ itemId, prompt, options }) => ({ itemId, prompt, options })) } };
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
    return { profile: profile || { level: "school", language: "en", goals: "" }, progress: progressSummary(progress) };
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
