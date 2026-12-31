// Administrator AI, concept lessons and document practice. Registered from
// `aiRoutes.js` so these endpoints share the same identity resolver, rate limiter and
// audit trail as the rest of `/api/ai`.
import express from "express";
import { recordAudit, requireCapability } from "./ai/security.js";
import { canErp, institutionalRoleOf, requireConfirmation, requireErp } from "./ai/erpAccess.js";
import { answerAdminQuestion, runAdminTool, toolsFor } from "./ai/admin/assistant.js";
import { REPORTS, buildReport, reportById, reportToCsv, reportToDocx, reportToPdf, reportToXlsx, statusLine } from "./ai/admin/reports.js";
import { approveReport, listApprovals, revokeApproval } from "./ai/admin/approvals.js";
import { listTemplates, resolveTemplate, saveTemplate } from "./ai/admin/templates.js";
import { buildConceptLesson, conceptCatalogue } from "./ai/teaching/concept.js";
import { TEACHING_LEVELS, levelSummary } from "./ai/levels.js";
import { LANGS } from "./ai/lang/catalog.js";
import {
  QUESTION_FORMATS,
  DIFFICULTIES,
  chapterList,
  deletePracticePaper,
  generatePracticePaper,
  getPracticePaper,
  listPracticePapers,
  practiceAnalytics,
  regeneratePracticePaper,
  submitPracticeAttempt,
} from "./ai/practice/generate.js";
import { getDocument } from "./ai/rag.js";
import { cancelUploadJob, getUploadJob, listUploadJobs, retryUploadJob, startUpload } from "./ai/uploads.js";

const CONTENT_TYPES = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function registerAdminRoutes(app, { route }) {
  const fileRoute = (handler) => async (req, res) => {
    try {
      const identity = await req.aiIdentity();
      const payload = await handler(identity, req);
      res.setHeader("Content-Type", payload.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${payload.fileName}"`);
      if (payload.status) res.setHeader("X-Report-Status", payload.status.replace(/[^\x20-\x7E]/g, "-"));
      return res.send(payload.buffer);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message || "The export failed." });
    }
  };

  /* ---------------- Administrator assistant ---------------- */

  app.get("/api/ai/admin/assistant/tools", route(async (identity) => {
    if (!canErp(identity, "erp.assistant")) {
      return {
        allowed: false,
        role: institutionalRoleOf(identity),
        message: "The college administrator assistant is available to administrators, principals and coordinators.",
        tools: [],
      };
    }
    return {
      allowed: true,
      role: institutionalRoleOf(identity),
      tools: toolsFor(identity),
      examples: [
        "How many admission applications are pending?",
        "Which students have outstanding fees in Grade 10?",
        "Show the class-wise fee collection for 2025-26.",
        "Which students have not submitted the examination form?",
        "List attendance shortages below 75%.",
        "What is our NAAC readiness and what evidence is missing?",
      ],
    };
  }));

  app.post("/api/ai/admin/assistant", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    if (!canErp(identity, "erp.assistant")) {
      const error = new Error("The college administrator assistant is not available for this role.");
      error.statusCode = 403;
      error.code = "role_not_permitted";
      throw error;
    }
    const question = String(req.body?.question || "").slice(0, 500);
    const answer = await answerAdminQuestion(identity, question, { includeNarrative: req.body?.narrative !== false });
    await recordAudit(identity, "admin_assistant_query", question, {
      tool: answer.meta?.tool || "none",
      rows: answer.meta?.rowCount || 0,
    });
    return answer;
  }));

  app.post("/api/ai/admin/assistant/report", route(async (identity, req) => {
    if (!canErp(identity, "erp.assistant")) {
      const error = new Error("The college administrator assistant is not available for this role.");
      error.statusCode = 403;
      throw error;
    }
    const { tool, result } = await runAdminTool(identity, String(req.body?.toolId || ""), req.body?.params || {});
    await recordAudit(identity, "admin_report_run", tool.label);
    return {
      tool,
      title: result.title,
      columns: result.columns,
      rows: result.rows,
      totals: result.totals,
      answer: result.answer,
    };
  }));

  app.get("/api/ai/admin/reports", route(async (identity) => ({
    reports: REPORTS.filter((report) => canErp(identity, report.capability)),
    formats: Object.keys(CONTENT_TYPES),
  })));

  app.get("/api/ai/admin/templates", route(async (identity) => {
    requireCapability(identity, "ai.chat");
    return { templates: await listTemplates(identity), canEdit: canErp(identity, "erp.templates.write") };
  }));

  app.put("/api/ai/admin/templates/:id", route(async (identity, req) => {
    requireErp(identity, "erp.templates.write");
    requireConfirmation(req.body, "change this reporting template");
    return { template: await saveTemplate(identity, req.params.id, req.body || {}) };
  }));

  app.get("/api/ai/admin/approvals", route(async (identity) => {
    requireErp(identity, "erp.reports.export");
    return { approvals: await listApprovals(identity), canApprove: canErp(identity, "erp.reports.approve") };
  }));

  app.post("/api/ai/admin/reports/:id/approve", route(async (identity, req) => {
    requireErp(identity, "erp.reports.approve");
    requireConfirmation(req.body, "approve this report");
    const report = reportById(req.params.id);
    if (!report) {
      const error = new Error(`Unknown report "${req.params.id}".`);
      error.statusCode = 404;
      throw error;
    }
    const built = await buildReport(identity, report.id, req.body?.params || {});
    const approval = await approveReport(identity, report.id, {
      fingerprint: built.meta.fingerprint,
      note: req.body?.note || "",
    });
    return { approval, report: { id: report.id, rows: built.rows.length, fingerprint: built.meta.fingerprint } };
  }));

  app.post("/api/ai/admin/reports/:id/approval/revoke", route(async (identity, req) => {
    requireErp(identity, "erp.reports.approve");
    requireConfirmation(req.body, "withdraw this approval");
    return { approval: await revokeApproval(identity, req.params.id, { note: req.body?.note || "" }) };
  }));

  app.get("/api/ai/admin/reports/:id/status", route(async (identity, req) => {
    const report = reportById(req.params.id);
    if (!report) {
      const error = new Error(`Unknown report "${req.params.id}".`);
      error.statusCode = 404;
      throw error;
    }
    if (!canErp(identity, report.capability) || !canErp(identity, "erp.reports.export")) {
      const error = new Error("Your role does not permit this report.");
      error.statusCode = 403;
      throw error;
    }
    const template = req.query.template ? await resolveTemplate(identity, String(req.query.template)) : null;
    const built = await buildReport(identity, report.id, req.query, { template });
    return { id: report.id, label: report.label, status: statusLine(built), meta: built.meta, rows: built.rows.length };
  }));

  app.get("/api/ai/admin/reports/:id.:format", fileRoute(async (identity, req) => {
    const report = reportById(req.params.id);
    if (!report) {
      const error = new Error(`Unknown report "${req.params.id}".`);
      error.statusCode = 404;
      throw error;
    }
    if (!canErp(identity, report.capability) || !canErp(identity, "erp.reports.export")) {
      const error = new Error("Your role does not permit exporting this report.");
      error.statusCode = 403;
      throw error;
    }
    const template = req.query.template ? await resolveTemplate(identity, String(req.query.template)) : null;
    if (template && template.report !== report.id) {
      const error = new Error(`Template "${template.id}" is for report "${template.report}", not "${report.id}".`);
      error.statusCode = 422;
      throw error;
    }
    const built = await buildReport(identity, report.id, req.query, { template });
    const format = String(req.params.format || "csv").toLowerCase();
    if (!CONTENT_TYPES[format]) {
      const error = new Error(`Export as ${Object.keys(CONTENT_TYPES).join(", ")}.`);
      error.statusCode = 422;
      throw error;
    }
    const buffer = format === "xlsx"
      ? reportToXlsx(built)
      : format === "pdf"
        ? reportToPdf(built)
        : format === "docx"
          ? await reportToDocx(built)
          : Buffer.from(reportToCsv(built), "utf8");
    await recordAudit(identity, "admin_report_export", `${report.label} (${format}${template ? `, template ${template.id}` : ""})`);
    return {
      contentType: CONTENT_TYPES[format],
      fileName: `${template ? `${template.id}-` : ""}${report.id}.${format}`,
      status: statusLine(built),
      buffer,
    };
  }));

  /* ---------------- Concept lessons ---------------- */

  app.get("/api/ai/concept/catalogue", route(async (identity, req) => ({
    levels: TEACHING_LEVELS.map(levelSummary),
    languages: LANGS.map(({ id, label, native }) => ({ id, label, native })),
    topics: conceptCatalogue(String(req.query.subject || "")),
  })));

  app.post("/api/ai/concept", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    const body = req.body || {};
    const levelId = String(body.level || body.mode || "intermediate").toLowerCase();
    if (!TEACHING_LEVELS.some((level) => level.id === levelId)) {
      const error = new Error(`Choose one of the teaching levels: ${TEACHING_LEVELS.map((level) => level.id).join(", ")}.`);
      error.statusCode = 422;
      throw error;
    }
    const result = await buildConceptLesson({
      subject: String(body.subject || "general"),
      topic: String(body.topic || "").slice(0, 120),
      question: String(body.question || "").slice(0, 400),
      levelId,
      language: String(body.language || "en").toLowerCase(),
    });
    await recordAudit(identity, "concept_lesson", `${result.meta.subject}: ${result.meta.title} (${levelId})`);
    return result;
  }));

  /* ---------------- Document practice ---------------- */

  app.get("/api/ai/practice/catalogue", route(async () => ({
    formats: QUESTION_FORMATS,
    difficulties: DIFFICULTIES,
    levels: TEACHING_LEVELS.map(levelSummary),
  })));

  app.get("/api/ai/practice/chapters/:documentId", route(async (identity, req) => {
    requireCapability(identity, "ai.documents.read");
    const document = await getDocument(identity, req.params.documentId);
    if (!document) {
      const error = new Error("Document not found.");
      error.statusCode = 404;
      throw error;
    }
    return { chapters: chapterList(document), document: { id: document.id, title: document.title, pages: document.pages } };
  }));

  app.get("/api/ai/practice", route(async (identity) => {
    requireCapability(identity, "ai.chat");
    return { papers: await listPracticePapers(identity) };
  }));

  app.post("/api/ai/practice", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    const { paper, chapters } = await generatePracticePaper(identity, req.body || {});
    await recordAudit(identity, "practice_generated", `${paper.documentTitle}: ${paper.items.length} items (${paper.generator})`);
    return { paper, chapters };
  }));

  app.get("/api/ai/practice/analytics", route(async (identity) => {
    requireCapability(identity, "ai.chat");
    return practiceAnalytics(identity);
  }));

  app.get("/api/ai/practice/:id", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    return { paper: await getPracticePaper(identity, req.params.id) };
  }));

  app.delete("/api/ai/practice/:id", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    return deletePracticePaper(identity, req.params.id);
  }));

  app.post("/api/ai/practice/:id/regenerate", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    const { paper, chapters } = await regeneratePracticePaper(identity, req.params.id, req.body || {});
    await recordAudit(identity, "practice_regenerated", `${paper.documentTitle}: ${paper.items.length} items from ${paper.regeneratedFrom}`);
    return { paper, chapters };
  }));

  app.post("/api/ai/practice/:id/attempt", route(async (identity, req) => {
    requireCapability(identity, "ai.chat");
    const { attempt } = await submitPracticeAttempt(identity, req.params.id, req.body || {});
    await recordAudit(identity, "practice_attempt", `${attempt.paperId}: ${attempt.percentage}%`);
    return { attempt };
  }));

  /* ---------------- Document uploads (progress, status, retry) ---------------- */


  app.post("/api/ai/documents/upload", express.raw({ type: () => true, limit: "64mb" }), route(async (identity, req) => {
    requireCapability(identity, "ai.documents.write");
    const filename = String(req.query.filename || req.get("x-rakini-filename") || "upload").slice(0, 200);
    const mimeType = String(req.get("content-type") || req.query.mimeType || "").slice(0, 120);
    const sourceType = String(req.query.sourceType || "");
    const metadata = {
      subject: String(req.query.subject || "") || null,
      language: String(req.query.language || "") || null,
      notes: String(req.query.notes || "") || null,
    };
    const job = await startUpload(identity, {
      buffer: req.body,
      filename,
      mimeType,
      sourceType,
      title: String(req.query.title || filename),
      shared: req.query.shared === "true" && ["teacher", "admin"].includes(String(identity.role).toLowerCase()),
      metadata,
    });
    return { job };
  }));

  app.get("/api/ai/documents/jobs", route(async (identity) => {
    requireCapability(identity, "ai.documents.read");
    return { jobs: await listUploadJobs(identity) };
  }));

  app.get("/api/ai/documents/jobs/:id", route(async (identity, req) => {
    requireCapability(identity, "ai.documents.read");
    return { job: await getUploadJob(identity, req.params.id) };
  }));

  app.post("/api/ai/documents/jobs/:id/retry", route(async (identity, req) => {
    requireCapability(identity, "ai.documents.write");
    return { job: await retryUploadJob(identity, req.params.id) };
  }));

  app.post("/api/ai/documents/jobs/:id/cancel", route(async (identity, req) => {
    requireCapability(identity, "ai.documents.write");
    return { job: await cancelUploadJob(identity, req.params.id) };
  }));
}
