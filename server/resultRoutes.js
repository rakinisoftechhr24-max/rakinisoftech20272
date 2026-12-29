import * as XLSX from "xlsx";
import {
  decideCorrection,
  createExam,
  deleteExam,
  finalizeExam,
  generateResults,
  getAnalysis,
  getAudit,
  getConfig,
  getExam,
  getLedger,
  getMarks,
  getOverview,
  getRegistry,
  getResults,
  getStudentResults,
  getTeacherReports,
  listExams,
  publishResults,
  requestCorrection,
  saveMarks,
  saveTemplate,
  syncRegistry,
  updateClassSubjects,
  updateConfig,
  updateExam,
  updateStudentRecord,
  verifyExam,
} from "./examResults.js";

function route(handler) {
  return async (req, res) => {
    try {
      const identity = await req.resultIdentity();
      const payload = await handler(identity, req);
      if (payload && payload.__file) {
        res.setHeader("Content-Type", payload.contentType);
        res.setHeader("Content-Disposition", `attachment; filename="${payload.fileName}"`);
        return res.send(payload.buffer);
      }
      return res.json(payload);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message || "The result request failed." });
    }
  };
}

function ledgerWorkbook(ledger) {
  const subjects = ledger.exam.subjects;
  const header = [
    "Sr. No.", "Student name", "Enrollment no.", "Hall ticket",
    ...subjects.flatMap((subject) => (subject.hasPractical
      ? [`${subject.name} internal`, `${subject.name} external`, `${subject.name} practical internal`, `${subject.name} practical external`, `${subject.name} total`]
      : [`${subject.name} internal`, `${subject.name} external`, `${subject.name} total`])),
    "Overall total", "Maximum marks", "Percentage", "Result", "Class", "Backlogs",
  ];
  const rows = ledger.rows.map((row) => [
    row.serial, row.studentName, row.enrollmentNo, row.hallTicket,
    ...subjects.flatMap((subject) => {
      const score = row.subjects.find((entry) => entry.subjectId === subject.id);
      return subject.hasPractical
        ? [score?.internal ?? "", score?.external ?? "", score?.practicalInternal ?? "", score?.practicalExternal ?? "", score?.total ?? ""]
        : [score?.internal ?? "", score?.external ?? "", score?.total ?? ""];
    }),
    row.total, row.max, row.percentage, row.resultStatus, row.division, (row.backlogs || []).join(", "),
  ]);

  const sheet = XLSX.utils.aoa_to_sheet([
    [`${ledger.exam.name} · Marks Ledger`],
    [`${ledger.exam.className} · Academic year ${ledger.exam.academicYear || "—"}`],
    [],
    header,
    ...rows,
  ]);
  sheet["!cols"] = header.map((_, index) => ({ wch: index === 1 ? 26 : index === 5 ? 18 : 14 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Marks Ledger");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
  return buffer;
}

export function registerResultRoutes(app, { resolveIdentity, rateLimit }) {
  const guard = rateLimit || ((_req, _res, next) => next());
  const limit = (req, res, next) => {
    req.resultIdentity = () => resolveIdentity(req);
    return guard(req, res, next);
  };

  app.get("/api/results/overview", limit, route((identity) => getOverview(identity)));

  app.get("/api/results/config", limit, route((identity) => getConfig(identity)));
  app.put("/api/results/config", limit, route((identity, req) => updateConfig(identity, req.body || {})));
  app.put("/api/results/template", limit, route((identity, req) => saveTemplate(identity, req.body || {})));

  app.get("/api/results/registry", limit, route((identity) => getRegistry(identity)));
  app.post("/api/results/registry", limit, route((identity, req) => syncRegistry(identity, req.body || {})));
  app.put("/api/results/classes/:classId/subjects", limit, route((identity, req) => updateClassSubjects(identity, req.params.classId, req.body || {})));
  app.patch("/api/results/students/:studentId", limit, route((identity, req) => updateStudentRecord(identity, req.params.studentId, req.body || {})));

  app.get("/api/results/exams", limit, route((identity) => listExams(identity)));
  app.post("/api/results/exams", limit, route((identity, req) => createExam(identity, req.body || {})));
  app.get("/api/results/exams/:examId", limit, route((identity, req) => getExam(identity, req.params.examId)));
  app.patch("/api/results/exams/:examId", limit, route((identity, req) => updateExam(identity, req.params.examId, req.body || {})));
  app.delete("/api/results/exams/:examId", limit, route((identity, req) => deleteExam(identity, req.params.examId)));

  app.get("/api/results/exams/:examId/marks", limit, route((identity, req) => getMarks(identity, req.params.examId)));
  app.put("/api/results/exams/:examId/marks", limit, route((identity, req) => saveMarks(identity, req.params.examId, req.body || {})));

  app.post("/api/results/exams/:examId/verify", limit, route((identity, req) => verifyExam(identity, req.params.examId)));
  app.post("/api/results/exams/:examId/finalize", limit, route((identity, req) => finalizeExam(identity, req.params.examId)));
  app.post("/api/results/exams/:examId/generate", limit, route((identity, req) => generateResults(identity, req.params.examId)));
  app.post("/api/results/exams/:examId/publish", limit, route((identity, req) => publishResults(identity, req.params.examId)));

  app.get("/api/results/exams/:examId/results", limit, route((identity, req) => getResults(identity, req.params.examId)));
  app.get("/api/results/exams/:examId/ledger", limit, route((identity, req) => getLedger(identity, req.params.examId)));
  app.get("/api/results/exams/:examId/analysis", limit, route((identity, req) => getAnalysis(identity, req.params.examId)));
  app.get("/api/results/exams/:examId/audit", limit, route((identity, req) => getAudit(identity, req.params.examId)));
  app.get("/api/results/audit", limit, route((identity, req) => getAudit(identity, String(req.query.examId || ""))));

  app.get("/api/results/exams/:examId/ledger.xlsx", limit, route(async (identity, req) => {
    const ledger = await getLedger(identity, req.params.examId);
    return {
      __file: true,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: `${ledger.exam.className}-${ledger.exam.name}-ledger.xlsx`.replace(/[^\w.-]+/g, "-"),
      buffer: ledgerWorkbook(ledger),
    };
  }));

  app.get("/api/results/exams/:examId/corrections", limit, route(async (identity, req) => {
    const detail = await getExam(identity, req.params.examId);
    return { corrections: detail.corrections };
  }));
  app.post("/api/results/exams/:examId/corrections", limit, route((identity, req) => requestCorrection(identity, req.params.examId, req.body || {})));
  app.post("/api/results/exams/:examId/corrections/:correctionId/decide", limit, route((identity, req) => (
    decideCorrection(identity, req.params.examId, req.params.correctionId, req.body || {})
  )));

  app.get("/api/results/teacher/reports", limit, route((identity) => getTeacherReports(identity)));
  app.get("/api/results/student/results", limit, route((identity) => getStudentResults(identity)));

  app.use("/api/results", (req, res) => res.status(404).json({ error: "Unknown result endpoint." }));
}
