// End-to-end regression for the institutional ERP layer and the administrator
// assistant: register sync, admissions and document verification, fees and
// payments, attendance shortages, examination forms, accreditation evidence,
// the assistant's answers, report exports, role scoping and document practice
// generation. API only, so it runs without a browser:
//   rm -rf server/data && npm run test:erp
import JSZip from "jszip";

const API = process.env.API_ORIGIN || "http://localhost:8787";
const COLLEGE = "erp-test-college";
const stamp = Date.now().toString().slice(-5);

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) console.log(`  ok   ${name}`);
  else {
    console.log(`  FAIL ${name} ${detail}`);
    failures.push(name);
  }
};

const headers = (role = "admin", extra = {}) => ({
  "content-type": "application/json",
  "x-rakini-role": role,
  "x-rakini-user": `${role}-${stamp}`,
  "x-rakini-name": encodeURIComponent(`${role} tester`),
  "x-rakini-college": COLLEGE,
  ...extra,
});

async function call(method, path, { role = "admin", body, extra } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: headers(role, extra),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

async function waitForJob(jobId) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const { data } = await call("GET", `/api/ai/documents/jobs/${jobId}`);
    const job = data?.job;
    if (job && ["done", "failed", "cancelled"].includes(job.status)) return job;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

async function main() {
  const health = await fetch(`${API}/api/health`);
  if (!health.ok) throw new Error(`The API is not answering at ${API}. Start it with npm run dev:api.`);

  console.log("\nRegister");
  const registry = await call("POST", "/api/results/registry", {
    body: {
      classes: [
        { name: "Grade 10 · A", subjects: [{ name: "Mathematics", teacherId: "t1" }, { name: "Science", teacherId: "t2" }] },
        { name: "Grade 9 · B", subjects: [{ name: "Mathematics", teacherId: "t1" }] },
      ],
      teachers: [
        { id: "t1", name: "Meera Shah" },
        { id: "t2", name: "Rohan Desai" },
      ],
      students: [
        { id: "s1", name: "Aarav Patil", classId: "grade-10-a", enrollmentNo: "RK1001" },
        { id: "s2", name: "Isha Rao", classId: "grade-10-a", enrollmentNo: "RK1002" },
        { id: "s3", name: "Kabir Nair", classId: "grade-9-b", enrollmentNo: "RK1003" },
        { id: "s4", name: "Diya Kulkarni", classId: "grade-9-b", enrollmentNo: "RK1004" },
      ],
    },
  });
  check("registry sync accepts the demo college", registry.status === 200, JSON.stringify(registry.data).slice(0, 200));

  const students = (await call("GET", "/api/erp/students")).data;
  check("ERP reads the shared register", students?.students?.total === 4, JSON.stringify(students).slice(0, 200));

  console.log("\nAdmissions");
  const admission = await call("POST", "/api/erp/admissions", {
    body: {
      name: `Test Applicant ${stamp}`,
      email: "applicant@example.com",
      classId: "grade-10-a",
      programme: "Science",
      stage: "form-submitted",
      confirm: "CONFIRM",
    },
  });
  check("admission is created", admission.status === 200 && admission.data?.admission?.id, JSON.stringify(admission.data).slice(0, 200));
  const admissionId = admission.data?.admission?.id;
  const pending = await call("GET", "/api/erp/admissions?pendingOnly=true");
  check("pending admission is listed", (pending.data?.admissions?.length || 0) >= 1, JSON.stringify(pending.data).slice(0, 200));

  const documents = admission.data?.admission?.documents || [];
  for (const document of documents) {
    const response = await call("POST", `/api/erp/admissions/${admissionId}/documents/${document.id}`, {
      body: { status: "verified", confirm: "CONFIRM" },
    });
    check(`document ${document.label} is verified`, response.status === 200, JSON.stringify(response.data).slice(0, 200));
  }
  const verified = await call("GET", "/api/erp/admissions");
  const record = verified.data?.admissions?.find((row) => row.id === admissionId);
  check("every required document is verified", record?.documentsVerified === 3 && record?.documentsMissing?.length === 0, JSON.stringify(record).slice(0, 300));
  const afterVerification = (await call("GET", "/api/erp/overview")).data?.overview;
  check("no documents are left pending", afterVerification?.admissions?.documentsPending === 0, JSON.stringify(afterVerification?.admissions));

  const badClass = await call("POST", "/api/erp/admissions", { body: { name: "Ghost", classId: "grade-99-z", confirm: "CONFIRM" } });
  check("unknown class is rejected", badClass.status === 422, `status ${badClass.status}`);

  console.log("\nFees");
  for (const [index, studentId] of ["s1", "s2", "s3"].entries()) {
    const fee = await call("POST", "/api/erp/fees", {
      body: {
        studentId,
        confirm: "CONFIRM",
        total: 60000,
        heads: [{ name: "Tuition", amount: 50000 }, { name: "Transport", amount: 10000 }],
        installments: [
          { label: "Term 1", amount: 30000, dueDate: "2026-04-10" },
          { label: "Term 2", amount: 30000, dueDate: "2026-09-10" },
        ],
      },
    });
    if (index === 0) {
      check("fee record is created", fee.status === 200 && Boolean(fee.data?.fee?.id), JSON.stringify(fee.data).slice(0, 200));
      const installmentId = fee.data?.fee?.installments?.[0]?.id;
      if (!fee.data?.fee?.id) return;
      const payment = await call("POST", `/api/erp/fees/${fee.data.fee.id}/payments`, {
        body: { amount: 30000, installmentId, method: "UPI", reference: `UPI${stamp}`, confirm: "CONFIRM" },
      });
      check("payment is recorded", payment.status === 200 && payment.data?.fee?.paid === 30000, JSON.stringify(payment.data).slice(0, 200));
    }
  }
  const summary = (await call("GET", "/api/erp/fees")).data?.summary;
  check("fee summary totals the ledger", summary?.payable === 180000 && summary?.collected === 30000, JSON.stringify(summary).slice(0, 200));
  check("outstanding matches the ledger", summary?.outstanding === 150000, JSON.stringify(summary).slice(0, 200));

  console.log("\nAttendance");
  await call("POST", "/api/erp/attendance", { body: { studentId: "s1", month: "2026-01", present: 24, total: 25, confirm: "CONFIRM" } });
  await call("POST", "/api/erp/attendance", { body: { studentId: "s2", month: "2026-01", present: 15, total: 25, confirm: "CONFIRM" } });
  const shortages = (await call("GET", "/api/erp/attendance?threshold=75")).data;
  const shortageRows = shortages?.shortages?.shortages || [];
  check("shortage list keeps only the low student", shortageRows.length === 1 && shortageRows[0].studentId === "s2", JSON.stringify(shortages).slice(0, 300));

  console.log("\nOverview and examination forms");
  const overview = (await call("GET", "/api/erp/overview")).data?.overview;
  check("overview counts students", overview?.students?.total === 4, JSON.stringify(overview));
  check("overview counts outstanding fees", overview?.fees?.outstanding === 150000, JSON.stringify(overview?.fees));
  check("overview counts verified admissions", (overview?.admissions?.total || 0) >= 1, JSON.stringify(overview?.admissions));
  const forms = await call("GET", "/api/erp/exams/forms");
  check("examination form status answers", forms.status === 200 && Array.isArray(forms.data?.forms), JSON.stringify(forms.data).slice(0, 200));

  console.log("\nAccreditation");
  const readinessBefore = (await call("GET", "/api/erp/accreditation/readiness?framework=naac")).data?.readiness;
  check("readiness reports every NAAC metric", readinessBefore?.metrics?.length === 12, String(readinessBefore?.metrics?.length));
  const evidence = await call("POST", "/api/erp/evidence", {
    body: { title: `Enrolment register ${stamp}`, framework: "naac", criteria: ["2"], academicYear: "2026-27", confirm: "CONFIRM" },
  });
  check("evidence is registered", evidence.status === 200 && evidence.data?.evidence?.id, JSON.stringify(evidence.data).slice(0, 200));
  const evidenceId = evidence.data?.evidence?.id;
  const validated = await call("POST", `/api/erp/evidence/${evidenceId}/validate`, { body: { status: "validated", confirm: "CONFIRM" } });
  check("evidence can be validated", validated.data?.evidence?.status === "validated", JSON.stringify(validated.data).slice(0, 200));
  const readinessAfter = (await call("GET", "/api/erp/accreditation/readiness?framework=naac")).data?.readiness;
  check("readiness counts validated evidence", readinessAfter?.score > 0 && readinessAfter.score >= readinessBefore?.score, `${readinessBefore?.score} -> ${readinessAfter?.score}`);
  const readyMetric = readinessAfter?.metrics?.find((metric) => metric.id === "2.1");
  check("metric 2.1 is ready", readyMetric?.status === "ready", JSON.stringify(readyMetric).slice(0, 200));

  console.log("\nAdministrator assistant");
  const tools = (await call("GET", "/api/ai/admin/assistant/tools")).data;
  check("assistant lists the reports this role can run", tools?.tools?.length >= 10, String(tools?.tools?.length));
  const ask = await call("POST", "/api/ai/admin/assistant", { body: { question: "Which students have outstanding fees?" } });
  check("assistant answers from the college records", ask.status === 200 && ask.data?.meta?.rowCount === 3, JSON.stringify(ask.data).slice(0, 300));
  const unknown = await call("POST", "/api/ai/admin/assistant", { body: { question: "Tell me a joke" } });
  check("assistant refuses off-topic questions", unknown.status === 200 && (unknown.data?.meta?.tool === "none" || !unknown.data?.meta?.rowCount), JSON.stringify(unknown.data).slice(0, 300));

  console.log("\nReport exports");
  const csv = await call("GET", "/api/ai/admin/reports/admissions-pending.csv");
  check("CSV export answers", csv.status === 200 && String(csv.headers.get("content-type")).includes("text/csv"), `status ${csv.status}`);
  const xlsx = await call("GET", "/api/ai/admin/reports/fees-outstanding.xlsx");
  check("XLSX export answers", xlsx.status === 200 && String(xlsx.headers.get("content-type")).includes("spreadsheet"), `status ${xlsx.status}`);
  const pdf = await call("GET", "/api/ai/admin/reports/fees-outstanding.pdf");
  check("PDF export answers", pdf.status === 200 && String(pdf.headers.get("content-type")).includes("pdf"), `status ${pdf.status}`);

  console.log("\nRole scoping");
  const teacherFees = await call("GET", "/api/erp/fees", { role: "teacher" });
  check("teachers cannot read the fee ledger", teacherFees.status === 403, `status ${teacherFees.status}`);
  const teacherAssistant = await call("POST", "/api/ai/admin/assistant", { role: "teacher", body: { question: "How many admissions are pending?" } });
  check("teachers cannot use the administrator assistant", teacherAssistant.status === 403, `status ${teacherAssistant.status}`);
  const coordinator = await call("GET", "/api/erp/fees", { role: "admin", extra: { "x-rakini-institutional-role": "accreditation-coordinator" } });
  check("the institutional role narrows the base role", coordinator.status === 403, `status ${coordinator.status}`);
  const audit = (await call("GET", "/api/erp/audit")).data?.audit || [];
  check("writes reach the audit trail", audit.length > 0, String(audit.length));

  console.log("\nDocument studio");
  const buffer = Buffer.from([
    "Chapter 1: Photosynthesis",
    "Photosynthesis converts light energy into chemical energy. Chlorophyll absorbs red and blue light.",
    "The light reactions split water and release oxygen. The Calvin cycle fixes carbon dioxide into glucose.",
    "Chapter 2: Respiration",
    "Glycolysis breaks glucose into pyruvate in the cytoplasm. The Krebs cycle runs in the mitochondria.",
    "Oxidative phosphorylation produces most of the ATP.",
  ].join("\n"));
  const upload = await fetch(`${API}/api/ai/documents/upload?filename=chapter-notes.txt&title=Chapter%20notes`, {
    method: "POST",
    headers: { ...headers("admin"), "content-type": "text/plain" },
    body: buffer,
  });
  const uploadData = await upload.json();
  check("upload is queued", upload.status === 200 && uploadData?.job?.id, JSON.stringify(uploadData).slice(0, 200));
  const job = await waitForJob(uploadData?.job?.id);
  check("upload finishes indexing", job?.status === "done", JSON.stringify(job).slice(0, 200));

  const chapters = (await call("GET", `/api/ai/practice/chapters/${job?.documentId}`)).data;
  check("chapter picker lists the document sections", Array.isArray(chapters?.chapters) && chapters.chapters.length >= 1, JSON.stringify(chapters).slice(0, 300));

  const paper = await call("POST", "/api/ai/practice", {
    body: { documentId: job?.documentId, questionCount: 6, difficulty: "intermediate", formats: ["mcq", "short"] },
  });
  check("practice paper is generated", paper.status === 200 && (paper.data?.paper?.items?.length || 0) >= 4, JSON.stringify(paper.data).slice(0, 300));
  if (!paper.data?.paper?.id) return;
  check("practice paper carries marks and time", paper.data?.paper?.marks > 0 && paper.data?.paper?.timeLimitMin > 0, JSON.stringify(paper.data?.paper).slice(0, 200));

  const answers = Object.fromEntries((paper.data?.paper?.items || []).map((item) => [item.id, item.answer || item.modelAnswer || "answer"]));
  const attempt = await call("POST", `/api/ai/practice/${paper.data?.paper?.id}/attempt`, { body: { answers } });
  check("practice attempt is marked", attempt.status === 200 && typeof attempt.data?.attempt?.percentage === "number", JSON.stringify(attempt.data).slice(0, 200));

  console.log("\nReporting templates, approval and criterion detail");
  const templates = await call("GET", "/api/ai/admin/templates");
  check("templates are listed", templates.status === 200 && (templates.data?.templates?.length || 0) >= 8, JSON.stringify(templates.data).slice(0, 200));
  const universityTemplate = (templates.data?.templates || []).find((entry) => entry.id === "university-enrolment");
  check("university template declares the fields it cannot supply", Boolean(universityTemplate?.dataGaps?.length), JSON.stringify(universityTemplate).slice(0, 200));

  const templateEdit = await call("PUT", "/api/ai/admin/templates/university-enrolment", { body: { title: "Enrolment return (edited)" } });
  check("template edit needs CONFIRM", templateEdit.status === 428, JSON.stringify(templateEdit.data).slice(0, 160));
  const savedTemplate = await call("PUT", "/api/ai/admin/templates/university-enrolment", {
    body: { confirm: "CONFIRM", title: "Enrolment return (edited)", signatories: ["Principal", "Registrar"] },
  });
  check("template edit is saved", savedTemplate.status === 200 && savedTemplate.data?.template?.title === "Enrolment return (edited)", JSON.stringify(savedTemplate.data).slice(0, 200));

  const principal = { "x-rakini-institutional-role": "principal" };
  const approveWithoutConfirm = await call("POST", "/api/ai/admin/reports/students-stats/approve", { body: {}, extra: principal });
  check("approval needs CONFIRM", approveWithoutConfirm.status === 428, JSON.stringify(approveWithoutConfirm.data).slice(0, 160));
  const approved = await call("POST", "/api/ai/admin/reports/students-stats/approve", {
    body: { confirm: "CONFIRM", note: "IQAC review" },
    extra: principal,
  });
  check("principal can approve a report", approved.status === 200 && approved.data?.approval?.status === "approved", JSON.stringify(approved.data).slice(0, 200));

  const approvedExport = await call("GET", "/api/ai/admin/reports/students-stats.pdf", { extra: principal });
  check("approved export is stamped approved", /APPROVED/.test(approvedExport.headers.get("x-report-status") || ""), approvedExport.headers.get("x-report-status") || "no header");

  const docxBuffer = Buffer.from(await (await fetch(`${API}/api/ai/admin/reports/students-stats.docx?template=university-enrolment`, { headers: headers("admin", principal) })).arrayBuffer());
  check("docx export is a real Word package", docxBuffer.subarray(0, 2).toString() === "PK" && docxBuffer.includes(Buffer.from("word/document.xml")), `${docxBuffer.length} bytes`);
  const docxXml = await JSZip.loadAsync(docxBuffer).then((zip) => zip.file("word/document.xml").async("string")).catch(() => "");
  check("docx export carries the report metadata", /Period/.test(docxXml) && /STATUS/.test(docxXml) && /Missing information/.test(docxXml), docxXml.slice(0, 200));

  const status = await call("GET", "/api/ai/admin/reports/students-stats/status", { extra: principal });
  check("report status is exposed for the workspace", status.status === 200 && /APPROVED/.test(status.data?.status || ""), JSON.stringify(status.data).slice(0, 200));

  const studentApproval = await call("POST", "/api/ai/admin/reports/students-stats/approve", { role: "student", body: { confirm: "CONFIRM" } });
  check("a student cannot approve reports", studentApproval.status === 403, JSON.stringify(studentApproval.data).slice(0, 160));

  const criteria = await call("GET", "/api/erp/accreditation/criteria?framework=naac", { extra: { "x-rakini-institutional-role": "accreditation-coordinator" } });
  const criterionRows = criteria.data?.detail?.criteria || [];
  check("criterion detail lists every NAAC criterion", criteria.status === 200 && criterionRows.length >= 6, JSON.stringify(criteria.data).slice(0, 200));
  check("criterion detail separates available from missing", criterionRows.every((row) => Array.isArray(row.available) && Array.isArray(row.missing)), "shape mismatch");
  check("criterion detail names an owner and pending actions", criterionRows.every((row) => row.owner && Array.isArray(row.pendingActions)), "owner or actions missing");

  const revoke = await call("POST", "/api/ai/admin/reports/students-stats/approval/revoke", { body: { confirm: "CONFIRM" }, extra: principal });
  check("approval can be withdrawn", revoke.status === 200 && revoke.data?.approval?.status === "draft", JSON.stringify(revoke.data).slice(0, 200));

  console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll ERP checks passed.");
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
