// Read-only reporting tools for the College Administrator AI. Each tool answers one
// institutional question from real records: admissions, fee ledger, attendance,
// examination forms and accreditation readiness. No tool invents a figure; when
// there is no data it says so.
import {
  admissionStats,
  attendanceShortages,
  examFormStatus,
  facultyStats,
  feeSummary,
  listAdmissions,
  listFees,
  registerSnapshot,
  studentStats,
} from "../../erp.js";
import { readiness, applicableFrameworks } from "../accreditation.js";

export const MAX_ROWS = 60;

export function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export async function classLookup(identity) {
  const snapshot = await registerSnapshot(identity.collegeId);
  return snapshot.classes.map((klass) => ({ id: klass.id, name: klass.name }));
}

// Class names are "Grade 10 · A"; a question says "grade 10", "10 A" or "class 10a".
export function findClass(question, classes) {
  const text = String(question || "").toLowerCase().replace(/[·.]/g, " ").replace(/\s+/g, " ");
  for (const klass of classes) {
    const normalized = klass.name.toLowerCase().replace(/[·.]/g, " ").replace(/\s+/g, " ").trim();
    if (text.includes(normalized)) return klass;
    if (text.replace(/\s+/g, "").includes(normalized.replace(/\s+/g, ""))) return klass;
  }
  const grade = text.match(/(?:class|grade|std|standard)\s*(\d{1,2})\s*[-–]?\s*([a-z])?/);
  if (grade) {
    const number = grade[1];
    const section = grade[2] || "";
    const match = classes.find((klass) => {
      const name = klass.name.toLowerCase();
      return new RegExp(`(?:class|grade|std|standard)?\\s*${number}\\b`).test(name) && (!section || name.includes(section));
    });
    if (match) return match;
  }
  return null;
}

export function findMonth(question) {
  const text = String(question || "").toLowerCase();
  const iso = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const index = months.findIndex((month) => text.includes(month));
  if (index >= 0) {
    const year = (text.match(/\b(20\d{2})\b/) || [])[1] || String(new Date().getFullYear());
    return `${year}-${String(index + 1).padStart(2, "0")}`;
  }
  if (/this month|current month/.test(text)) return today().slice(0, 7);
  return "";
}

export function findAcademicYear(question) {
  const match = String(question || "").match(/\b(20\d{2})\s*[-/]\s*(\d{2})\b/);
  return match ? `${match[1]}-${match[2]}` : "";
}

export const ADMIN_TOOLS = [
  {
    id: "admissions.pending",
    label: "Pending admissions",
    capability: "erp.admissions.read",
    keywords: ["pending admission", "admission pending", "admission form", "incomplete registration", "admission status", "applications pending", "admissions", "pending applications"],
    patterns: [/admission.*(pending|status|incomplete|how many|count|report)/i, /(pending|incomplete).*admission/i, /how many.*(appl(y|ication)|admission)/i],
    async run(identity, params) {
      const rows = (await listAdmissions(identity, { academicYear: params.academicYear, pendingOnly: true }))
        .filter((row) => !params.classId || row.classId === params.classId);
      const withDocs = rows.filter((row) => row.documentsMissing.length > 0);
      return {
        title: "Pending admissions",
        columns: [
          { key: "name", label: "Applicant" },
          { key: "className", label: "Class" },
          { key: "stageLabel", label: "Stage" },
          { key: "documentsMissing", label: "Documents missing", join: true },
          { key: "submittedAt", label: "Submitted", date: true },
        ],
        rows,
        totals: { pending: rows.length, documentsPending: withDocs.length },
        answer: rows.length
          ? `${rows.length} admission ${rows.length === 1 ? "application is" : "applications are"} pending${withDocs.length ? `, and ${withDocs.length} of them still ${withDocs.length === 1 ? "has" : "have"} documents to verify` : ""}.`
          : "No admission applications are pending.",
        sources: rows.map((row) => ({ type: "admission", id: row.id, label: `${row.name} · ${row.className || "unassigned"}` })),
      };
    },
  },
  {
    id: "admissions.documents",
    label: "Pending document verification",
    capability: "erp.admissions.read",
    keywords: ["document verification", "pending document", "documents pending", "verify document", "missing document"],
    patterns: [/document.*(verify|pending|missing|incomplete)/i],
    async run(identity, params) {
      const rows = (await listAdmissions(identity, { academicYear: params.academicYear }))
        .filter((row) => row.stage !== "rejected" && row.documentsMissing.length > 0)
        .filter((row) => !params.classId || row.classId === params.classId);
      return {
        title: "Admissions with pending documents",
        columns: [
          { key: "name", label: "Applicant" },
          { key: "className", label: "Class" },
          { key: "documentsMissing", label: "Missing", join: true },
          { key: "documentsVerified", label: "Verified" },
        ],
        rows,
        totals: { applicants: rows.length, documents: rows.reduce((sum, row) => sum + row.documentsMissing.length, 0) },
        answer: rows.length
          ? `${rows.length} ${rows.length === 1 ? "applicant has" : "applicants have"} unverified documents (${rows.reduce((sum, row) => sum + row.documentsMissing.length, 0)} documents in total).`
          : "Every applicant's documents are verified.",
        sources: rows.map((row) => ({ type: "admission", id: row.id, label: row.name })),
      };
    },
  },
  {
    id: "admissions.stats",
    label: "Admission statistics",
    capability: "erp.admissions.read",
    keywords: ["admission statistics", "admission report", "class-wise admission", "admission completion", "how many admissions", "admitted"],
    async run(identity, params) {
      const stats = await admissionStats(identity, { academicYear: params.academicYear });
      return {
        title: "Admission statistics by class",
        columns: [
          { key: "className", label: "Class" },
          { key: "total", label: "Applications" },
          { key: "admitted", label: "Admitted" },
          { key: "pending", label: "Pending" },
          { key: "documentsPending", label: "Documents pending" },
        ],
        rows: stats.byClass,
        totals: { total: stats.total, admitted: stats.admitted, pending: stats.pending, documentsPending: stats.documentsPending },
        answer: `${stats.total} applications in total: ${stats.admitted} admitted, ${stats.pending} pending, ${stats.documentsPending} with documents outstanding.`,
        sources: [],
      };
    },
  },
  {
    id: "fees.outstanding",
    label: "Outstanding fees",
    capability: "erp.fees.read",
    keywords: ["outstanding fee", "pending fee", "fee due", "not paid", "unpaid", "fee default", "dues"],
    patterns: [/(fee|fees).*(outstanding|due|pending|unpaid|default|not paid)/i, /(who|which student).*(not paid|has not paid|outstanding)/i],
    async run(identity, params) {
      const summary = await feeSummary(identity, { academicYear: params.academicYear });
      const rows = summary.rows
        .filter((row) => row.outstanding > 0)
        .filter((row) => !params.classId || row.classId === params.classId)
        .filter((row) => !params.status || row.status === params.status);
      return {
        title: "Students with outstanding fees",
        columns: [
          { key: "studentName", label: "Student" },
          { key: "enrollmentNo", label: "Enrolment" },
          { key: "className", label: "Class" },
          { key: "payable", label: "Payable", money: true },
          { key: "paid", label: "Paid", money: true },
          { key: "outstanding", label: "Outstanding", money: true },
          { key: "status", label: "Status" },
        ],
        rows: rows.slice(0, MAX_ROWS),
        truncated: rows.length > MAX_ROWS,
        totals: { students: rows.length, outstanding: rows.reduce((sum, row) => sum + row.outstanding, 0) },
        answer: rows.length
          ? `${rows.length} ${rows.length === 1 ? "student has" : "students have"} ${money(rows.reduce((sum, row) => sum + row.outstanding, 0))} outstanding${params.className ? ` in ${params.className}` : ""}.`
          : "No student has an outstanding balance.",
        sources: rows.slice(0, MAX_ROWS).map((row) => ({ type: "fee", id: row.id, label: `${row.studentName} · ${money(row.outstanding)}` })),
      };
    },
  },
  {
    id: "fees.classwise",
    label: "Class-wise pending fees",
    capability: "erp.fees.read",
    keywords: ["class-wise fee", "class fee", "fee by class", "class-wise pending"],
    async run(identity, params) {
      const summary = await feeSummary(identity, { academicYear: params.academicYear });
      return {
        title: "Class-wise fee position",
        columns: [
          { key: "className", label: "Class" },
          { key: "students", label: "Fee records" },
          { key: "payable", label: "Payable", money: true },
          { key: "paid", label: "Collected", money: true },
          { key: "outstanding", label: "Outstanding", money: true },
          { key: "overdue", label: "Overdue" },
        ],
        rows: summary.byClass,
        totals: { payable: summary.payable, collected: summary.collected, outstanding: summary.outstanding, overdue: summary.overdue },
        answer: `Across ${summary.students} fee records, ${money(summary.collected)} of ${money(summary.payable)} is collected and ${money(summary.outstanding)} is outstanding.`,
        sources: [],
      };
    },
  },
  {
    id: "fees.installments",
    label: "Installment tracking",
    capability: "erp.fees.read",
    keywords: ["installment", "instalment", "overdue payment", "due date", "part payment"],
    async run(identity, params) {
      const fees = await listFees(identity, { academicYear: params.academicYear });
      const rows = [];
      for (const fee of fees) {
        for (const installment of fee.installments || []) {
          const due = Math.max(0, Number(installment.amount || 0) - Number(installment.paid || 0));
          if (due <= 0) continue;
          rows.push({
            studentName: fee.studentName,
            enrollmentNo: fee.enrollmentNo,
            className: fee.className,
            installment: installment.label,
            dueDate: installment.dueDate,
            amount: Number(installment.amount || 0),
            paid: Number(installment.paid || 0),
            due,
            overdue: Boolean(installment.dueDate && installment.dueDate < today()),
          });
        }
      }
      const overdue = rows.filter((row) => row.overdue);
      return {
        title: "Installments still to be collected",
        columns: [
          { key: "studentName", label: "Student" },
          { key: "className", label: "Class" },
          { key: "installment", label: "Installment" },
          { key: "dueDate", label: "Due", date: true },
          { key: "amount", label: "Amount", money: true },
          { key: "paid", label: "Paid", money: true },
          { key: "due", label: "Due now", money: true },
          { key: "overdue", label: "Overdue", boolean: true },
        ],
        rows: rows.slice(0, MAX_ROWS),
        truncated: rows.length > MAX_ROWS,
        totals: { installments: rows.length, overdue: overdue.length, due: rows.reduce((sum, row) => sum + row.due, 0) },
        answer: `${rows.length} installments are still open${overdue.length ? `, and ${overdue.length} are past their due date` : ""}, totalling ${money(rows.reduce((sum, row) => sum + row.due, 0))}.`,
        sources: [],
      };
    },
  },
  {
    id: "fees.collection",
    label: "Fee collection report",
    capability: "erp.fees.read",
    keywords: ["collection report", "fee collection", "collected", "collection"],
    async run(identity, params) {
      const summary = await feeSummary(identity, { academicYear: params.academicYear });
      return {
        title: "Fee collection report",
        columns: [
          { key: "className", label: "Class" },
          { key: "payable", label: "Payable", money: true },
          { key: "paid", label: "Collected", money: true },
          { key: "outstanding", label: "Outstanding", money: true },
        ],
        rows: summary.byClass,
        totals: { payable: summary.payable, collected: summary.collected, outstanding: summary.outstanding, fullyPaid: summary.fullyPaid },
        answer: `${money(summary.collected)} collected of ${money(summary.payable)} (${summary.fullyPaid} of ${summary.students} students fully paid).`,
        sources: [],
      };
    },
  },
  {
    id: "exams.pending",
    label: "Examination forms not submitted",
    capability: "erp.exams.read",
    keywords: ["examination form", "exam form", "not submitted", "form pending", "did not submit"],
    patterns: [/(exam|examination).*(form|forms).*(pending|not submitted|missing)/i, /(not submitted|did not submit).*(exam|examination|form)/i],
    async run(identity, params) {
      const status = await examFormStatus(identity, { formId: params.formId });
      const forms = status.forms.filter((form) => !params.classId || form.missingStudents.some((student) => student.classId === params.classId));
      const rows = forms.flatMap((form) => form.missingStudents
        .filter((student) => !params.classId || student.classId === params.classId)
        .map((student) => ({ ...student, formName: form.formName, closesAt: form.closesAt })));
      return {
        title: "Students who have not submitted the examination form",
        columns: [
          { key: "studentName", label: "Student" },
          { key: "enrollmentNo", label: "Enrolment" },
          { key: "className", label: "Class" },
          { key: "formName", label: "Form" },
          { key: "closesAt", label: "Closes", date: true },
        ],
        rows: rows.slice(0, MAX_ROWS),
        truncated: rows.length > MAX_ROWS,
        totals: { missing: rows.length, forms: forms.length },
        answer: rows.length
          ? `${rows.length} ${rows.length === 1 ? "student has" : "students have"} not submitted an examination form across ${forms.length} ${forms.length === 1 ? "form" : "forms"}.`
          : "Every eligible student has submitted their examination form.",
        sources: rows.slice(0, MAX_ROWS).map((row) => ({ type: "student", id: row.studentId, label: row.studentName })),
      };
    },
  },
  {
    id: "exams.fees",
    label: "Examination fee status",
    capability: "erp.exams.read",
    keywords: ["examination fee", "exam fee", "fee status of exam", "exam payment"],
    async run(identity, params) {
      const status = await examFormStatus(identity, { formId: params.formId });
      const rows = status.forms.flatMap((form) => form.unpaidStudents.map((student) => ({ ...student, formName: form.formName, fee: form.fee })));
      return {
        title: "Examination fees pending",
        columns: [
          { key: "studentName", label: "Student" },
          { key: "enrollmentNo", label: "Enrolment" },
          { key: "className", label: "Class" },
          { key: "formName", label: "Form" },
          { key: "fee", label: "Fee", money: true },
          { key: "status", label: "Payment" },
        ],
        rows: rows.slice(0, MAX_ROWS),
        truncated: rows.length > MAX_ROWS,
        totals: { pending: rows.length, forms: status.forms.length },
        answer: rows.length
          ? `${rows.length} examination ${rows.length === 1 ? "application is" : "applications are"} awaiting fee payment.`
          : "All submitted examination applications are paid.",
        sources: rows.slice(0, MAX_ROWS).map((row) => ({ type: "student", id: row.studentId, label: row.studentName })),
      };
    },
  },
  {
    id: "exams.eligibility",
    label: "Examination eligibility",
    capability: "erp.exams.read",
    keywords: ["eligibility", "eligible", "attendance shortage exam", "not eligible"],
    async run(identity, params) {
      const status = await examFormStatus(identity, { formId: params.formId });
      const attendance = await attendanceShortages(identity, { threshold: 75, classId: params.classId });
      const shortIds = new Set(attendance.shortages.map((row) => row.studentId));
      const rows = status.forms.flatMap((form) => form.missingStudents
        .filter((student) => shortIds.has(student.studentId))
        .map((student) => ({ ...student, formName: form.formName, reason: "Attendance below 75% and form not submitted" })));
      return {
        title: "Students at risk of ineligibility",
        columns: [
          { key: "studentName", label: "Student" },
          { key: "className", label: "Class" },
          { key: "formName", label: "Form" },
          { key: "reason", label: "Reason" },
        ],
        rows: rows.slice(0, MAX_ROWS),
        totals: { atRisk: rows.length, attendanceTracked: attendance.tracked, untracked: attendance.untracked },
        answer: rows.length
          ? `${rows.length} ${rows.length === 1 ? "student is" : "students are"} below the attendance threshold and have no examination form on record.`
          : "No student is currently flagged for both low attendance and a missing form.",
        sources: rows.slice(0, MAX_ROWS).map((row) => ({ type: "student", id: row.studentId, label: row.studentName })),
      };
    },
  },
  {
    id: "students.stats",
    label: "Student statistics",
    capability: "erp.students.read",
    keywords: ["total student", "how many student", "student count", "class-wise student", "inactive", "dropout", "retention", "student statistics"],
    patterns: [/how many students?/i, /student.*(count|strength|statistics|inactive|dropout)/i],
    async run(identity) {
      const stats = await studentStats(identity);
      return {
        title: "Students by class",
        columns: [
          { key: "className", label: "Class" },
          { key: "students", label: "Students" },
          { key: "withFeeRecord", label: "Fee records" },
          { key: "attendanceShortage", label: "Attendance shortage" },
        ],
        rows: stats.byClass,
        totals: {
          total: stats.total,
          classes: stats.classes,
          withoutFeeRecord: stats.withoutFeeRecord,
          attendanceShortage: stats.attendanceShortage,
        },
        answer: `${stats.total} students across ${stats.classes} classes. ${stats.withoutFeeRecord} have no fee record and ${stats.attendanceShortage} are below the attendance threshold.`,
        sources: [],
      };
    },
  },
  {
    id: "students.attendance",
    label: "Attendance shortages",
    capability: "erp.attendance.read",
    keywords: ["attendance", "shortage", "absent", "low attendance"],
    patterns: [/attendance.*(shortage|below|low|absent|short)/i],
    async run(identity, params) {
      const result = await attendanceShortages(identity, { threshold: params.threshold || 75, classId: params.classId });
      return {
        title: `Attendance below ${result.threshold}%`,
        columns: [
          { key: "studentName", label: "Student" },
          { key: "enrollmentNo", label: "Enrolment" },
          { key: "className", label: "Class" },
          { key: "month", label: "Month" },
          { key: "percentage", label: "Attendance", percent: true },
        ],
        rows: result.shortages,
        totals: { shortages: result.shortages.length, tracked: result.tracked, untracked: result.untracked },
        answer: result.shortages.length
          ? `${result.shortages.length} ${result.shortages.length === 1 ? "student is" : "students are"} below ${result.threshold}% attendance. ${result.untracked} students have no attendance record yet.`
          : `No attendance shortage below ${result.threshold}%. ${result.untracked} students have no attendance record yet.`,
        sources: result.shortages.map((row) => ({ type: "student", id: row.studentId, label: row.studentName })),
      };
    },
  },
  {
    id: "staff.stats",
    label: "Faculty statistics",
    capability: "erp.students.read",
    keywords: ["faculty", "teacher count", "staff", "workload", "how many teacher"],
    async run(identity) {
      const stats = await facultyStats(identity);
      return {
        title: "Faculty and subject allocation",
        columns: [
          { key: "className", label: "Class" },
          { key: "subjects", label: "Subjects" },
          { key: "teachers", label: "Teachers" },
          { key: "unassigned", label: "Unassigned subjects" },
        ],
        rows: stats.byClass,
        totals: { teachers: stats.teachers, subjects: stats.subjects, unassignedSubjects: stats.unassignedSubjects },
        answer: `${stats.teachers} teachers cover ${stats.subjects} subjects; ${stats.unassignedSubjects} ${stats.unassignedSubjects === 1 ? "subject has" : "subjects have"} no teacher assigned.`,
        sources: [],
      };
    },
  },
  {
    id: "institution.pending",
    label: "Pending institutional activities",
    capability: "erp.admissions.read",
    keywords: ["pending activit", "todays report", "today report", "summary", "overview", "class-wise pending", "what is pending"],
    patterns: [/(what|which).*(pending|needs? action|overdue)/i, /(todays?|daily).*(report|summary|briefing)/i],
    async run(identity, params) {
      const admissions = await admissionStats(identity);
      const fees = await feeSummary(identity, { academicYear: params.academicYear });
      const exams = await examFormStatus(identity);
      const rows = [
        { area: "Admissions", pending: admissions.pending, detail: `${admissions.documentsPending} with documents pending` },
        { area: "Fees", pending: fees.rows.filter((row) => row.outstanding > 0).length, detail: `${money(fees.outstanding)} outstanding, ${fees.overdue} overdue` },
        { area: "Examination forms", pending: exams.totals.missing, detail: `${exams.totals.feePending} fee payments pending` },
      ];
      return {
        title: "Pending activities today",
        columns: [
          { key: "area", label: "Area" },
          { key: "pending", label: "Pending" },
          { key: "detail", label: "Detail" },
        ],
        rows,
        totals: { pending: rows.reduce((sum, row) => sum + row.pending, 0) },
        answer: `${admissions.pending} admissions, ${rows[1].pending} fee accounts and ${exams.totals.missing} examination forms need action.`,
        sources: [],
      };
    },
  },
  {
    id: "accreditation.readiness",
    label: "Accreditation readiness",
    capability: "erp.accreditation.read",
    keywords: ["naac", "readiness", "criterion", "aqar", "ssr", "accreditation", "nirf", "aishe", "university report", "board report", "nba", "aicte", "ugc"],
    async run(identity, params) {
      const report = await readiness(identity, params.framework || "naac");
      return {
        title: `${report.framework.label} readiness`,
        columns: [
          { key: "id", label: "Metric" },
          { key: "criterionTitle", label: "Criterion" },
          { key: "title", label: "Requirement" },
          { key: "value", label: "Value held" },
          { key: "status", label: "Status" },
          { key: "evidenceRequired", label: "Evidence needed", join: true },
        ],
        rows: report.metrics,
        totals: {
          metrics: report.metrics.length,
          ready: report.metrics.filter((row) => row.status === "ready").length,
          dataOnly: report.metrics.filter((row) => row.status === "data-only").length,
          missing: report.metrics.filter((row) => row.status === "missing").length,
          score: report.score,
        },
        answer: `${report.framework.label}: ${report.metrics.filter((row) => row.status === "ready").length} of ${report.metrics.length} requirements have both data and validated evidence (${report.score}%). ${report.metrics.filter((row) => row.status === "missing").length} are missing entirely.`,
        sources: [],
        extra: { criteria: report.criteria, evidence: report.evidence, disclaimer: report.disclaimer },
      };
    },
  },
  {
    id: "accreditation.gaps",
    label: "Accreditation data gaps",
    capability: "erp.accreditation.read",
    keywords: ["missing evidence", "data gap", "gap", "what is missing", "missing document for naac"],
    async run(identity, params) {
      const report = await readiness(identity, params.framework || "naac");
      const rows = report.metrics.filter((row) => row.status !== "ready");
      return {
        title: `${report.framework.label} gaps`,
        columns: [
          { key: "id", label: "Metric" },
          { key: "title", label: "Requirement" },
          { key: "status", label: "Gap" },
          { key: "evidenceRequired", label: "Evidence needed", join: true },
        ],
        rows,
        totals: { gaps: rows.length, metrics: report.metrics.length },
        answer: rows.length
          ? `${rows.length} of ${report.metrics.length} ${report.framework.label} requirements are not yet supported by both data and evidence.`
          : `Every ${report.framework.label} requirement in this system has data and validated evidence.`,
        sources: [],
      };
    },
  },
  {
    id: "accreditation.frameworks",
    label: "Applicable frameworks",
    capability: "erp.accreditation.read",
    keywords: ["which framework", "frameworks apply", "applicable", "compliance framework"],
    async run(identity) {
      const result = await applicableFrameworks(identity);
      return {
        title: "Frameworks for this institution",
        columns: [
          { key: "label", label: "Framework" },
          { key: "applies", label: "Applies", boolean: true },
          { key: "reason", label: "Why" },
        ],
        rows: result.frameworks,
        totals: { applicable: result.frameworks.filter((row) => row.applies).length },
        answer: result.needsProfile
          ? "The institution profile is empty, so applicability cannot be decided. Set the institution type, programmes and recognitions first."
          : `${result.frameworks.filter((row) => row.applies).length} frameworks apply to this institution: ${result.frameworks.filter((row) => row.applies).map((row) => row.label).join(", ")}.`,
        sources: [],
      };
    },
  },
];

export const TOOL_BY_ID = new Map(ADMIN_TOOLS.map((tool) => [tool.id, tool]));
