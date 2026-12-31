// Report catalogue and file exports for the administrator AI. A report is always a
// named tool run against real records, so the downloaded file and the on-screen
// answer can never disagree.
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import { runAdminTool } from "./assistant.js";
import { money } from "./tools.js";
import { buildDocx } from "./docx.js";
import { approvalStatus, fingerprintReport } from "./approvals.js";
import { getInstitution } from "../accreditation.js";

export const REPORTS = [
  { id: "admissions-pending", label: "Pending admissions", tool: "admissions.pending", capability: "erp.admissions.read" },
  { id: "admissions-documents", label: "Pending document verification", tool: "admissions.documents", capability: "erp.admissions.read" },
  { id: "admissions-stats", label: "Admission statistics", tool: "admissions.stats", capability: "erp.admissions.read" },
  { id: "fees-outstanding", label: "Outstanding fees", tool: "fees.outstanding", capability: "erp.fees.read" },
  { id: "fees-classwise", label: "Class-wise fees", tool: "fees.classwise", capability: "erp.fees.read" },
  { id: "fees-collection", label: "Fee collection", tool: "fees.collection", capability: "erp.fees.read" },
  { id: "fees-installments", label: "Installment tracking", tool: "fees.installments", capability: "erp.fees.read" },
  { id: "exams-pending", label: "Examination forms not submitted", tool: "exams.pending", capability: "erp.exams.read" },
  { id: "exams-fees", label: "Examination fee status", tool: "exams.fees", capability: "erp.exams.read" },
  { id: "exams-eligibility", label: "Examination eligibility", tool: "exams.eligibility", capability: "erp.exams.read" },
  { id: "students-stats", label: "Student statistics", tool: "students.stats", capability: "erp.students.read" },
  { id: "attendance-shortages", label: "Attendance shortages", tool: "students.attendance", capability: "erp.attendance.read" },
  { id: "faculty-stats", label: "Faculty statistics", tool: "staff.stats", capability: "erp.students.read" },
  { id: "pending-activities", label: "Pending institutional activities", tool: "institution.pending", capability: "erp.admissions.read" },
  { id: "naac-readiness", label: "NAAC readiness", tool: "accreditation.readiness", capability: "erp.accreditation.read" },
  { id: "naac-gaps", label: "NAAC data gaps", tool: "accreditation.gaps", capability: "erp.accreditation.read" },
  { id: "frameworks", label: "Applicable frameworks", tool: "accreditation.frameworks", capability: "erp.accreditation.read" },
];

export function reportById(id) {
  return REPORTS.find((report) => report.id === id) || null;
}

function cellText(value, column) {
  if (Array.isArray(value)) return value.join(", ");
  if (column?.money) return money(value);
  if (column?.percent) return `${value}%`;
  if (column?.boolean) return value ? "Yes" : "No";
  if (value === null || value === undefined) return "";
  return String(value);
}

// The academic year starts in June, so a report generated in January belongs to the
// year that began the previous June.
function academicYearLabel(now = new Date()) {
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}

// `verified` counts are only reported when the rows carry the flag; a report whose
// rows have no verification field says "not tracked" instead of implying zero.
function verificationCounts(rows) {
  const flagged = rows.filter((row) => typeof row.verified === "boolean");
  if (!flagged.length) return { verified: null, unverified: null };
  return {
    verified: flagged.filter((row) => row.verified).length,
    unverified: flagged.filter((row) => !row.verified).length,
  };
}

export async function buildReport(identity, reportId, params = {}, { template = null } = {}) {
  const report = reportById(reportId);
  if (!report) {
    const error = new Error(`Unknown report "${reportId}".`);
    error.statusCode = 404;
    throw error;
  }
  const { tool, result } = await runAdminTool(identity, report.tool, params);
  const institution = await getInstitution(identity).catch(() => null);
  const built = {
    id: report.id,
    label: report.label,
    tool,
    title: template?.title || result.title,
    subtitle: template?.subtitle || "",
    columns: result.columns,
    rows: result.rows,
    totals: result.totals || {},
    answer: result.answer,
    generatedAt: new Date().toISOString(),
    source: "Rakini ERP records",
  };
  const fingerprint = fingerprintReport(built);
  built.meta = {
    institution: institution?.name || "Institution name not set",
    institutionType: institution?.type || "",
    affiliation: institution?.university || institution?.board || "",
    period: String(params.period || (/^\d{4}-\d{2}$/.test(String(institution?.academicYear || "")) ? institution.academicYear : academicYearLabel())),
    framework: template?.framework || "institution",
    template: template ? { id: template.id, label: template.label } : null,
    source: built.source,
    generatedAt: built.generatedAt,
    rows: built.rows.length,
    ...verificationCounts(built.rows),
    missing: template?.dataGaps || [],
    signatories: template?.signatories || ["Principal"],
    fingerprint,
    approval: await approvalStatus(identity.collegeId, report.id, fingerprint),
    disclaimer: "Generated from Rakini ERP records. Verify against the source register before submission.",
  };
  return built;
}

export function statusLine(report) {
  const approval = report.meta?.approval;
  if (!approval) return "STATUS: DRAFT — not approved";
  if (approval.status === "approved" && !approval.stale) {
    return `STATUS: APPROVED by ${approval.approvedByName || approval.approvedBy} on ${String(approval.approvedAt).slice(0, 10)}`;
  }
  if (approval.status === "approved" && approval.stale) {
    return "STATUS: DRAFT — the data changed after approval, so approval must be renewed";
  }
  return "STATUS: DRAFT — not approved";
}

export function metaLines(report) {
  const meta = report.meta || {};
  const lines = [
    statusLine(report),
    `Institution: ${meta.institution || "not set"}${meta.affiliation ? ` (${meta.affiliation})` : ""}`,
    `Period: ${meta.period || "not set"} · Framework: ${meta.framework || "institution"}`,
    `Source: ${report.source} · Generated: ${report.generatedAt}`,
    `Rows: ${report.rows.length} · Verified: ${meta.verified === null ? "not tracked in these records" : `${meta.verified} verified, ${meta.unverified} unverified`}`,
  ];
  if (report.meta?.template) lines.push(`Template: ${report.meta.template.label}`);
  if (report.meta?.missing?.length) lines.push(`Missing information: ${report.meta.missing.join("; ")}`);
  lines.push(report.meta?.disclaimer || "");
  return lines.filter(Boolean);
}

export async function reportToDocx(report) {
  return buildDocx({
    title: report.title,
    subtitle: report.subtitle || report.meta?.template?.label || "",
    metaLines: metaLines(report),
    sections: [
      {
        heading: "Data",
        columns: report.columns,
        rows: report.rows,
      },
      {
        heading: "Totals",
        lines: Object.keys(report.totals || {}).length ? [JSON.stringify(report.totals, null, 2)] : ["No totals for this report."],
      },
      {
        heading: "Signatories",
        lines: (report.meta?.signatories || []).map((role) => `${role}: ______________________`),
      },
    ],
  });
}

export function reportToCsv(report) {
  const header = report.columns.map((column) => column.label);
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [header, ...report.rows.map((row) => report.columns.map((column) => cellText(row[column.key], column)))];
  return lines.map((cells) => cells.map(escape).join(",")).join("\n");
}

export function reportToXlsx(report) {
  const header = report.columns.map((column) => column.label);
  const rows = report.rows.map((row) => report.columns.map((column) => {
    const value = row[column.key];
    if (Array.isArray(value)) return value.join(", ");
    return value ?? "";
  }));
  const sheet = XLSX.utils.aoa_to_sheet([
    [report.title],
    [statusLine(report)],
    [`Source: ${report.source}`, `Generated: ${report.generatedAt}`],
    [],
    header,
    ...rows,
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Report");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}

export function reportToPdf(report) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const margin = 36;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const colWidth = width / Math.max(1, report.columns.length);
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = margin;

  const line = (text, size = 9, bold = false) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.text(String(text).slice(0, 160), margin, y);
    y += size + 5;
  };

  line(report.title, 15, true);
  line(statusLine(report), 9, true);
  line(`Source: ${report.source} · Generated: ${report.generatedAt}`, 8);
  if (report.meta?.institution) line(`Institution: ${report.meta.institution} · Period: ${report.meta.period}`, 8);
  y += 6;

  const drawHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    report.columns.forEach((column, index) => doc.text(String(column.label).slice(0, 22), margin + index * colWidth, y));
    y += 12;
    doc.setFont("helvetica", "normal");
  };
  drawHeader();

  for (const row of report.rows.slice(0, 400)) {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin;
      drawHeader();
    }
    report.columns.forEach((column, index) => {
      doc.text(cellText(row[column.key], column).slice(0, 26), margin + index * colWidth, y);
    });
    y += 11;
  }

  if (Object.keys(report.totals || {}).length) {
    y += 8;
    line(`Totals: ${JSON.stringify(report.totals)}`, 9, true);
  }
  return Buffer.from(doc.output("arraybuffer"));
}

export const REPORTS_BY_ID = Object.fromEntries(REPORTS.map((report) => [report.id, report]));
