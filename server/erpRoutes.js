// Institutional (ERP) API: the records the administrator AI reads and the writes a
// college administrator can make. Reads are open to the roles listed in
// `ai/erpAccess.js`; writes need `erp.records.write` and the literal confirmation
// string, so a voice command can never change a fee record on its own.
import {
  admissionStats,
  attendanceShortages,
  createAdmission,
  erpAudit,
  erpOverview,
  examFormStatus,
  facultyStats,
  feeSummary,
  listAdmissions,
  listAttendance,
  listFees,
  recordPayment,
  saveAttendance,
  setDocumentStatus,
  studentStats,
  updateAdmission,
  upsertFee,
  ADMISSION_STAGES,
  REQUIRED_DOCUMENTS,
} from "./erp.js";
import {
  ERP_ROLE_MATRIX,
  canErp,
  erpCapabilitiesFor,
  institutionalRoleOf,
  requireConfirmation,
  requireErp,
  auditErp,
} from "./ai/erpAccess.js";
import {
  FRAMEWORKS,
  METRICS,
  addEvidence,
  applicableFrameworks,
  criterionDetail,
  deleteEvidence,
  expiringEvidence,
  getInstitution,
  listEvidence,
  preparationChecklist,
  readiness,
  saveInstitution,
  validateEvidence,
} from "./ai/accreditation.js";
import { REPORTS } from "./ai/admin/reports.js";

export function registerErpRoutes(app, { resolveIdentity, rateLimit }) {
  const limit = rateLimit || ((_req, _res, next) => next());

  const route = (handler) => async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      const payload = await handler(identity, req);
      return res.json(payload);
    } catch (error) {
      const body = { error: error.message || "The request failed." };
      if (error.code) body.code = error.code;
      return res.status(error.statusCode || 500).json(body);
    }
  };

  app.use("/api/erp", limit);

  const params = (req) => ({
    classId: req.query.classId || "",
    academicYear: req.query.academicYear || "",
    month: req.query.month || "",
    q: req.query.q || "",
    stage: req.query.stage || "",
    status: req.query.status || "",
    framework: req.query.framework || "",
    criterion: req.query.criterion || "",
    department: req.query.department || "",
    pendingOnly: req.query.pendingOnly === "true",
    formId: req.query.formId || "",
  });

  app.get("/api/erp/security/matrix", route(async (identity) => ({
    institutionalRole: institutionalRoleOf(identity),
    capabilities: erpCapabilitiesFor(identity),
    matrix: ERP_ROLE_MATRIX,
    roles: ["student", "teacher", "hod", "college-admin", "principal", "accreditation-coordinator", "management", "super-admin"],
  })));

  app.get("/api/erp/overview", route(async (identity) => {
    requireErp(identity, "erp.admissions.read");
    return { overview: await erpOverview(identity) };
  }));

  /* ---------------- Admissions ---------------- */

  app.get("/api/erp/admissions", route(async (identity, req) => {
    requireErp(identity, "erp.admissions.read");
    return {
      admissions: await listAdmissions(identity, params(req)),
      stages: ADMISSION_STAGES,
      requiredDocuments: REQUIRED_DOCUMENTS,
      stats: await admissionStats(identity, { academicYear: req.query.academicYear || "" }),
    };
  }));

  app.post("/api/erp/admissions", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "add an admission record");
    const admission = await createAdmission(identity, req.body || {});
    await auditErp(identity, "admission_created", `${admission.name} · ${admission.className}`);
    return { admission };
  }));

  app.patch("/api/erp/admissions/:id", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "change an admission record");
    const admission = await updateAdmission(identity, req.params.id, req.body || {});
    await auditErp(identity, "admission_updated", admission.name);
    return { admission };
  }));

  app.post("/api/erp/admissions/:id/documents/:documentId", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "change a document status");
    const admission = await setDocumentStatus(identity, req.params.id, req.params.documentId, req.body || {});
    await auditErp(identity, "admission_document", `${admission.name} · ${req.body?.status}`);
    return { admission };
  }));

  /* ---------------- Fees ---------------- */

  app.get("/api/erp/fees", route(async (identity, req) => {
    requireErp(identity, "erp.fees.read");
    return {
      fees: await listFees(identity, params(req)),
      summary: await feeSummary(identity, { academicYear: req.query.academicYear || "" }),
    };
  }));

  app.post("/api/erp/fees", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "create or replace a fee record");
    const fee = await upsertFee(identity, req.body || {});
    await auditErp(identity, "fee_saved", `${fee.studentName} · ${fee.total}`);
    return { fee };
  }));

  app.post("/api/erp/fees/:id/payments", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "record a payment");
    const fee = await recordPayment(identity, req.params.id, req.body || {});
    await auditErp(identity, "fee_payment", `${fee.studentName} · ${req.body?.amount}`);
    return { fee };
  }));

  /* ---------------- Attendance ---------------- */

  app.get("/api/erp/attendance", route(async (identity, req) => {
    requireErp(identity, "erp.attendance.read");
    return {
      records: await listAttendance(identity, params(req)),
      shortages: await attendanceShortages(identity, {
        threshold: Number(req.query.threshold) || 75,
        classId: req.query.classId || "",
      }),
    };
  }));

  app.post("/api/erp/attendance", route(async (identity, req) => {
    requireErp(identity, "erp.records.write");
    requireConfirmation(req.body, "save an attendance record");
    const record = await saveAttendance(identity, req.body || {});
    await auditErp(identity, "attendance_saved", `${record.studentId} ${record.month}`);
    return { record };
  }));

  /* ---------------- Examinations, students, faculty ---------------- */

  app.get("/api/erp/exams/forms", route(async (identity, req) => {
    requireErp(identity, "erp.exams.read");
    return examFormStatus(identity, { formId: req.query.formId || "" });
  }));

  app.get("/api/erp/students", route(async (identity) => {
    requireErp(identity, "erp.students.read");
    return { students: await studentStats(identity) };
  }));

  app.get("/api/erp/faculty", route(async (identity) => {
    requireErp(identity, "erp.students.read");
    return { faculty: await facultyStats(identity) };
  }));

  /* ---------------- Institution profile and accreditation ---------------- */

  app.get("/api/erp/institution", route(async (identity) => {
    requireErp(identity, "erp.accreditation.read");
    return { institution: await getInstitution(identity), frameworks: await applicableFrameworks(identity) };
  }));

  app.put("/api/erp/institution", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.write");
    requireConfirmation(req.body, "change the institution profile");
    const institution = await saveInstitution(identity, req.body || {});
    await auditErp(identity, "institution_profile", institution.type || "profile updated");
    return { institution, frameworks: await applicableFrameworks(identity) };
  }));

  app.get("/api/erp/accreditation/catalog", route(async (identity) => {
    requireErp(identity, "erp.accreditation.read");
    return { frameworks: FRAMEWORKS, metrics: METRICS };
  }));

  app.get("/api/erp/accreditation/readiness", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.read");
    return { readiness: await readiness(identity, req.query.framework || "naac") };
  }));

  app.get("/api/erp/accreditation/criteria", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.read");
    return { detail: await criterionDetail(identity, req.query.framework || "naac", req.query.criterion || "") };
  }));

  app.get("/api/erp/accreditation/checklist", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.read");
    return preparationChecklist(identity, req.query.framework || "naac", req.query.kind || "aqar");
  }));

  app.get("/api/erp/evidence", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.read");
    return {
      evidence: await listEvidence(identity, params(req)),
      expiring: await expiringEvidence(identity),
    };
  }));

  app.post("/api/erp/evidence", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.write");
    const evidence = await addEvidence(identity, req.body || {});
    await auditErp(identity, "evidence_added", evidence.title);
    return { evidence };
  }));

  app.post("/api/erp/evidence/:id/validate", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.write");
    const evidence = await validateEvidence(identity, req.params.id, req.body || {});
    await auditErp(identity, "evidence_validated", `${evidence.title} · ${evidence.status}`);
    return { evidence };
  }));

  app.delete("/api/erp/evidence/:id", route(async (identity, req) => {
    requireErp(identity, "erp.accreditation.write");
    await auditErp(identity, "evidence_deleted", req.params.id);
    return deleteEvidence(identity, req.params.id);
  }));

  app.get("/api/erp/audit", route(async (identity, req) => {
    requireErp(identity, "erp.audit.read");
    return { audit: await erpAudit(identity, Number(req.query.limit) || 100) };
  }));

  app.get("/api/erp/reports", route(async (identity) => ({
    reports: REPORTS.filter((report) => canErp(identity, report.capability)),
  })));

}
