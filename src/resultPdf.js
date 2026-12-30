const A4 = { width: 595.28, height: 841.89 };
const LANDSCAPE = { width: 841.89, height: 595.28 };
const INK = [17, 24, 39];
const MUTED = [100, 106, 122];
const RULE = [214, 219, 230];
const PANEL = [246, 247, 251];
const ACCENT = [63, 58, 168];
const PASS = [21, 116, 71];
const FAIL = [176, 42, 55];

export const TEMPLATE_FIELD_LABELS = {
  institutionName: "Institution name",
  institutionAddress: "Institution address",
  examName: "Examination name",
  className: "Class",
  academicYear: "Academic year",
  studentName: "Student name",
  enrollmentNo: "Enrollment number",
  hallTicket: "Hall ticket number",
  total: "Overall total",
  maxTotal: "Maximum marks",
  percentage: "Percentage",
  grade: "Grade",
  division: "Class / Division",
  resultStatus: "Result status",
  backlogs: "Backlog subjects",
  issuedOn: "Issue date",
  "col.subject": "Table · subject column",
  "col.internal": "Table · internal column",
  "col.external": "Table · external column",
  "col.practicalInternal": "Table · practical internal column",
  "col.practicalExternal": "Table · practical external column",
  "col.total": "Table · subject total column",
  "col.max": "Table · maximum column",
  "col.result": "Table · result column",
};

export const TEMPLATE_TABLE_KEYS = ["col.subject", "col.internal", "col.external", "col.practicalInternal", "col.practicalExternal", "col.total", "col.max", "col.result"];

export const TEMPLATE_FIELD_GROUPS = [
  { label: "Institution", keys: ["institutionName", "institutionAddress", "examName", "className", "academicYear"] },
  { label: "Student", keys: ["studentName", "enrollmentNo", "hallTicket"] },
  { label: "Summary", keys: ["total", "maxTotal", "percentage", "grade", "division", "resultStatus", "backlogs", "issuedOn"] },
  { label: "Marks table columns", keys: TEMPLATE_TABLE_KEYS },
];

function valueOf(key, result) {
  switch (key) {
    case "institutionName": return result.institution?.name || "";
    case "institutionAddress": return result.institution?.address || "";
    case "examName": return result.examName || "";
    case "className": return result.className || "";
    case "academicYear": return result.academicYear || "";
    case "studentName": return result.studentName || "";
    case "enrollmentNo": return result.enrollmentNo || "";
    case "hallTicket": return result.hallTicket || "";
    case "total": return number(result.total);
    case "maxTotal": return number(result.maxTotal);
    case "percentage": return `${number(result.percentage)}%`;
    case "grade": return result.grade || "";
    case "division": return result.division || "";
    case "resultStatus": return result.resultStatus || "";
    case "backlogs": return (result.backlogSubjects || []).join(", ");
    case "issuedOn": return formatDate(new Date().toISOString());
    default: return "";
  }
}

function cellValue(key, subject) {
  if (!subject) return "";
  switch (key) {
    case "col.subject": return subject.name || "";
    case "col.internal": return number(subject.internal);
    case "col.external": return number(subject.external);
    case "col.practicalInternal": return subject.hasPractical ? number(subject.practicalInternal) : "—";
    case "col.practicalExternal": return subject.hasPractical ? number(subject.practicalExternal) : "—";
    case "col.total": return number(subject.total);
    case "col.max": return number(subject.max);
    case "col.result": return subject.passed ? "Pass" : "Fail";
    default: return "";
  }
}

function number(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "—";
  return Number.isInteger(parsed) ? String(parsed) : parsed.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function safeFileName(value) {
  return String(value || "result").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

function headerBlock(doc, result, { title = "Statement of Marks", width = A4.width, margin = 40 } = {}) {
  const institution = result.institution || {};
  doc.setFillColor(...PANEL);
  doc.rect(0, 0, width, 92, "F");
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(2);
  doc.line(0, 92, width, 92);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...INK);
  doc.text(institution.name || "Institution", margin, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  if (institution.address) doc.text(institution.address, margin, 54);
  doc.text(`Academic year ${result.academicYear || "—"}`, width - margin, 38, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(...ACCENT);
  doc.text(title.toUpperCase(), width / 2, 74, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text(result.examName || "Examination", width / 2, 88, { align: "center" });
  return 112;
}

function detailGrid(doc, result, y, { margin = 40, width = A4.width } = {}) {
  const rows = [
    ["Student name", result.studentName, "Enrollment number", result.enrollmentNo],
    ["Hall ticket number", result.hallTicket, "Class", result.className],
  ];
  const columnWidth = (width - margin * 2) / 2;
  doc.setFontSize(9.5);
  rows.forEach((row, index) => {
    const lineY = y + index * 20;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(row[0], margin, lineY);
    doc.text(row[2], margin + columnWidth, lineY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text(String(row[1] ?? "—"), margin + 92, lineY);
    doc.text(String(row[3] ?? "—"), margin + columnWidth + 92, lineY);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.5);
    doc.line(margin, lineY + 5, width - margin, lineY + 5);
  });
  return y + rows.length * 20 + 12;
}

function tableCell(doc, text, x, y, { align = "left", size = 9, bold = false, color = INK } = {}) {
  doc.setFont("helvetica", bold ? "bold" : "normal");
  doc.setFontSize(size);
  doc.setTextColor(...color);
  doc.text(String(text ?? ""), x, y, { align });
}

/**
 * Default official result statement used when the administrator has not
 * uploaded their own template.
 */
export async function createStudentResultPdf(result) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const width = A4.width;
  let y = headerBlock(doc, result);
  y = detailGrid(doc, result, y);

  const columns = result.subjects.some((subject) => subject.hasPractical)
    ? [
      { label: "Subject", x: margin + 6, align: "left", width: 150 },
      { label: "Internal", x: 250, align: "center" },
      { label: "External", x: 305, align: "center" },
      { label: "Pr. int.", x: 358, align: "center" },
      { label: "Pr. ext.", x: 408, align: "center" },
      { label: "Total", x: 462, align: "center" },
      { label: "Max", x: 505, align: "center" },
      { label: "Result", x: width - margin - 6, align: "right" },
    ]
    : [
      { label: "Subject", x: margin + 6, align: "left", width: 220 },
      { label: "Internal", x: 300, align: "center" },
      { label: "External", x: 370, align: "center" },
      { label: "Total", x: 445, align: "center" },
      { label: "Max", x: 500, align: "center" },
      { label: "Result", x: width - margin - 6, align: "right" },
    ];

  doc.setFillColor(...ACCENT);
  doc.rect(margin, y, width - margin * 2, 22, "F");
  columns.forEach((column) => tableCell(doc, column.label, column.x, y + 15, { align: column.align, size: 9, bold: true, color: [255, 255, 255] }));
  y += 22;

  doc.setFontSize(9);
  result.subjects.forEach((subject, index) => {
    if (index % 2 === 1) {
      doc.setFillColor(...PANEL);
      doc.rect(margin, y, width - margin * 2, 20, "F");
    }
    const status = subject.absent ? "Absent" : subject.passed ? "Pass" : "Fail";
    const values = columns.map((column) => {
      switch (column.label) {
        case "Subject": return `${subject.name}${subject.code ? ` (${subject.code})` : ""}`;
        case "Internal": return number(subject.internal);
        case "External": return number(subject.external);
        case "Pr. int.": return subject.hasPractical ? number(subject.practicalInternal) : "—";
        case "Pr. ext.": return subject.hasPractical ? number(subject.practicalExternal) : "—";
        case "Total": return number(subject.total);
        case "Max": return number(subject.max);
        default: return status;
      }
    });
    values.forEach((value, columnIndex) => {
      const column = columns[columnIndex];
      const color = column.label === "Result" ? (subject.passed ? PASS : FAIL) : INK;
      tableCell(doc, value, column.x, y + 14, { align: column.align, size: 9, color, bold: column.label === "Result" });
    });
    y += 20;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.4);
    doc.line(margin, y, width - margin, y);
  });

  doc.setFillColor(...PANEL);
  doc.rect(margin, y, width - margin * 2, 24, "F");
  tableCell(doc, "Grand total", margin + 6, y + 16, { bold: true });
  tableCell(doc, number(result.total), 445, y + 16, { align: "center", bold: true });
  tableCell(doc, number(result.maxTotal), 500, y + 16, { align: "center", bold: true });
  tableCell(doc, `${number(result.percentage)}%`, width - margin - 6, y + 16, { align: "right", bold: true });
  y += 44;

  const boxes = [
    ["Total marks", `${number(result.total)} / ${number(result.maxTotal)}`],
    ["Percentage", `${number(result.percentage)}%`],
    ["Grade", `${result.grade || "—"}${result.gradeLabel ? ` · ${result.gradeLabel}` : ""}`],
    ["Class", result.division || "—"],
  ];
  const boxWidth = (width - margin * 2 - 30) / 4;
  boxes.forEach((box, index) => {
    const x = margin + index * (boxWidth + 10);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, y, boxWidth, 46, 6, 6);
    tableCell(doc, box[0], x + 10, y + 17, { size: 8, color: MUTED });
    tableCell(doc, box[1], x + 10, y + 35, { size: 11, bold: true });
  });
  y += 66;

  doc.setDrawColor(...RULE);
  doc.setLineWidth(1);
  doc.line(margin, y, width - margin, y);
  tableCell(doc, "Result", margin, y + 20, { size: 10, bold: true });
  tableCell(doc, result.resultStatus || "—", margin + 44, y + 20, {
    size: 12,
    bold: true,
    color: result.resultStatus === "PASS" ? PASS : FAIL,
  });
  if (result.backlogSubjects?.length) {
    tableCell(doc, `Backlogs: ${result.backlogSubjects.join(", ")}`, margin + 160, y + 20, { size: 9, color: FAIL });
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("This statement is generated from finalized marks recorded in the examination system.", margin, A4.height - 44);
  doc.text(`Issued ${formatDate(new Date().toISOString())}`, width - margin, A4.height - 44, { align: "right" });
  return doc;
}

/**
 * Overlays student values on the administrator-provided PDF template. The
 * template page is copied once per student so the original layout, fonts and
 * artwork are preserved exactly.
 */
export async function createTemplateResultsPdf(results, template) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const bytes = dataUrlToBytes(template.dataUrl);
  const source = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const pages = await out.copyPages(source, results.map(() => 0));
  const fields = template.fields || [];
  const scalars = fields.filter((field) => !field.key.startsWith("col."));
  const columns = fields.filter((field) => field.key.startsWith("col."));
  const rowHeight = Number(template.rowHeight) || 18;

  results.forEach((result, index) => {
    const page = pages[index];
    out.addPage(page);
    const height = page.getHeight();
    const draw = (value, field) => {
      if (!value) return;
      const size = field.size || 10;
      const usedFont = field.bold ? bold : font;
      const text = String(value);
      const textWidth = usedFont.widthOfTextAtSize(text, size);
      let x = field.x;
      if (field.align === "center") x -= textWidth / 2;
      if (field.align === "right") x -= textWidth;
      page.drawText(text, {
        x,
        y: height - field.y - size * 0.8,
        size,
        font: usedFont,
        color: rgb(0.07, 0.09, 0.15),
      });
    };
    for (const field of scalars) draw(valueOf(field.key, result), field);
    if (columns.length) {
      const subjectColumn = columns.find((field) => field.key === "col.subject") || columns[0];
      result.subjects.forEach((subject, rowIndex) => {
        for (const column of columns) {
          const field = { ...column, y: column.y + rowIndex * rowHeight };
          if (field.y > height - 12) return;
          draw(cellValue(column.key, subject), field);
        }
      });
      // Guard against an accidental table that runs off the page.
      void subjectColumn;
    }
  });

  return out.save();
}

function dataUrlToBytes(dataUrl) {
  const base64 = String(dataUrl).split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function createConsolidatedResultsPdf(results, { template, title } = {}) {
  if (template?.dataUrl && template.fields?.length) {
    return { kind: "bytes", bytes: await createTemplateResultsPdf(results, template) };
  }
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  results.forEach((result, index) => {
    if (index > 0) doc.addPage();
    drawResultPage(doc, result, title);
  });
  return { kind: "doc", doc };
}

function drawResultPage(doc, result, title) {
  const margin = 40;
  const width = A4.width;
  let y = headerBlock(doc, result, { title: title || "Statement of Marks" });
  y = detailGrid(doc, result, y);

  const columns = result.subjects.some((subject) => subject.hasPractical)
    ? [
      { label: "Subject", x: margin + 6, align: "left" },
      { label: "Internal", x: 250, align: "center" },
      { label: "External", x: 305, align: "center" },
      { label: "Pr. int.", x: 358, align: "center" },
      { label: "Pr. ext.", x: 408, align: "center" },
      { label: "Total", x: 462, align: "center" },
      { label: "Max", x: 505, align: "center" },
      { label: "Result", x: width - margin - 6, align: "right" },
    ]
    : [
      { label: "Subject", x: margin + 6, align: "left" },
      { label: "Internal", x: 300, align: "center" },
      { label: "External", x: 370, align: "center" },
      { label: "Total", x: 445, align: "center" },
      { label: "Max", x: 500, align: "center" },
      { label: "Result", x: width - margin - 6, align: "right" },
    ];

  doc.setFillColor(...ACCENT);
  doc.rect(margin, y, width - margin * 2, 22, "F");
  columns.forEach((column) => tableCell(doc, column.label, column.x, y + 15, { align: column.align, size: 9, bold: true, color: [255, 255, 255] }));
  y += 22;
  result.subjects.forEach((subject, index) => {
    if (index % 2 === 1) {
      doc.setFillColor(...PANEL);
      doc.rect(margin, y, width - margin * 2, 20, "F");
    }
    const status = subject.absent ? "Absent" : subject.passed ? "Pass" : "Fail";
    const values = {
      Subject: `${subject.name}${subject.code ? ` (${subject.code})` : ""}`,
      Internal: number(subject.internal),
      External: number(subject.external),
      "Pr. int.": subject.hasPractical ? number(subject.practicalInternal) : "—",
      "Pr. ext.": subject.hasPractical ? number(subject.practicalExternal) : "—",
      Total: number(subject.total),
      Max: number(subject.max),
      Result: status,
    };
    columns.forEach((column) => tableCell(doc, values[column.label], column.x, y + 14, {
      align: column.align,
      size: 9,
      bold: column.label === "Result",
      color: column.label === "Result" ? (subject.passed ? PASS : FAIL) : INK,
    }));
    y += 20;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.4);
    doc.line(margin, y, width - margin, y);
  });
  doc.setFillColor(...PANEL);
  doc.rect(margin, y, width - margin * 2, 24, "F");
  tableCell(doc, "Grand total", margin + 6, y + 16, { bold: true });
  tableCell(doc, number(result.total), columns[columns.length - 3].x, y + 16, { align: "center", bold: true });
  tableCell(doc, number(result.maxTotal), columns[columns.length - 2].x, y + 16, { align: "center", bold: true });
  tableCell(doc, `${number(result.percentage)}%`, width - margin - 6, y + 16, { align: "right", bold: true });
  y += 44;
  const boxes = [
    ["Total marks", `${number(result.total)} / ${number(result.maxTotal)}`],
    ["Percentage", `${number(result.percentage)}%`],
    ["Grade", `${result.grade || "—"}${result.gradeLabel ? ` · ${result.gradeLabel}` : ""}`],
    ["Class", result.division || "—"],
  ];
  const boxWidth = (width - margin * 2 - 30) / 4;
  boxes.forEach((box, index) => {
    const x = margin + index * (boxWidth + 10);
    doc.setDrawColor(...RULE);
    doc.roundedRect(x, y, boxWidth, 46, 6, 6);
    tableCell(doc, box[0], x + 10, y + 17, { size: 8, color: MUTED });
    tableCell(doc, box[1], x + 10, y + 35, { size: 11, bold: true });
  });
  y += 66;
  doc.setDrawColor(...RULE);
  doc.line(margin, y, width - margin, y);
  tableCell(doc, "Result", margin, y + 20, { size: 10, bold: true });
  tableCell(doc, result.resultStatus || "—", margin + 44, y + 20, {
    size: 12,
    bold: true,
    color: result.resultStatus === "PASS" ? PASS : FAIL,
  });
  if (result.backlogSubjects?.length) {
    tableCell(doc, `Backlogs: ${result.backlogSubjects.join(", ")}`, margin + 160, y + 20, { size: 9, color: FAIL });
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Generated from finalized marks.", margin, A4.height - 44);
  doc.text(`Issued ${formatDate(new Date().toISOString())}`, width - margin, A4.height - 44, { align: "right" });
}

export async function createLedgerPdf(ledger) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const margin = 28;
  const width = LANDSCAPE.width;
  const subjects = ledger.exam.subjects;
  const practical = subjects.some((subject) => subject.hasPractical);

  const baseColumns = [
    { label: "Sr.", width: 24, align: "center" },
    { label: "Student name", width: 128, align: "left" },
    { label: "Enrollment", width: 74, align: "left" },
    { label: "Hall ticket", width: 64, align: "left" },
  ];
  const subjectColumns = subjects.flatMap((subject) => {
    const prefix = subject.code || subject.name.slice(0, 6);
    return practical
      ? [
        { label: `${prefix} int`, width: 40, align: "center", subject, key: "internal" },
        { label: `${prefix} ext`, width: 40, align: "center", subject, key: "external" },
        { label: `${prefix} p-int`, width: 42, align: "center", subject, key: "practicalInternal" },
        { label: `${prefix} p-ext`, width: 42, align: "center", subject, key: "practicalExternal" },
        { label: `${prefix} total`, width: 46, align: "center", subject, key: "total" },
      ]
      : [
        { label: `${prefix} int`, width: 48, align: "center", subject, key: "internal" },
        { label: `${prefix} ext`, width: 48, align: "center", subject, key: "external" },
        { label: `${prefix} total`, width: 54, align: "center", subject, key: "total" },
      ];
  });
  const tailColumns = [
    { label: "Overall", width: 52, align: "center" },
    { label: "Max", width: 44, align: "center" },
    { label: "%", width: 44, align: "center" },
    { label: "Result", width: 52, align: "center" },
    { label: "Class", width: 62, align: "center" },
  ];
  const columns = [...baseColumns, ...subjectColumns, ...tailColumns];
  const available = width - margin * 2;
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  const scale = totalWidth > available ? available / totalWidth : 1;

  let x = margin;
  for (const column of columns) {
    column.x = x;
    column.width *= scale;
    x += column.width;
  }

  const drawHead = (y) => {
    doc.setFillColor(...ACCENT);
    doc.rect(margin, y, available, 22, "F");
    columns.forEach((column) => {
      const cx = column.align === "left" ? column.x + 4 : column.x + column.width / 2;
      tableCell(doc, column.label, cx, y + 14, { align: column.align, size: 7.5, bold: true, color: [255, 255, 255] });
    });
    return y + 22;
  };

  const title = `${ledger.exam.className} · ${ledger.exam.name} · Marks Ledger`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text(title, margin, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    `Academic year ${ledger.exam.academicYear || "—"}${ledger.scopedToSubject ? " · subject-scoped copy" : ""} · generated ${formatDate(new Date().toISOString())}`,
    margin,
    48,
  );

  let y = drawHead(62);
  const rowHeight = 18;
  const bottom = LANDSCAPE.height - 40;

  ledger.rows.forEach((row) => {
    if (y + rowHeight > bottom) {
      doc.addPage();
      y = drawHead(margin);
    }
    if (row.serial % 2 === 0) {
      doc.setFillColor(...PANEL);
      doc.rect(margin, y, available, rowHeight, "F");
    }
    const values = {
      "Sr.": row.serial,
      "Student name": row.studentName,
      Enrollment: row.enrollmentNo,
      "Hall ticket": row.hallTicket,
      Overall: number(row.total),
      Max: number(row.max),
      "%": number(row.percentage),
      Result: row.resultStatus,
      Class: row.division,
    };
    columns.forEach((column) => {
      let value = values[column.label];
      if (column.subject) {
        const score = row.subjects.find((entry) => entry.subjectId === column.subject.id);
        value = score ? number(score[column.key]) : "—";
      }
      const cx = column.align === "left" ? column.x + 4 : column.x + column.width / 2;
      const color = column.label === "Result" ? (row.resultStatus === "PASS" ? PASS : FAIL) : INK;
      tableCell(doc, value, cx, y + 12, { align: column.align, size: 7.5, color });
    });
    y += rowHeight;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.3);
    doc.line(margin, y, width - margin, y);
  });

  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(`${ledger.rows.length} students · totals follow the finalized marks of this examination`, margin, LANDSCAPE.height - 22);
  return doc;
}

export async function createAnalysisPdf(analysis, exam) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const width = A4.width;
  const overall = analysis.overall;

  doc.setFillColor(...PANEL);
  doc.rect(0, 0, width, 86, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...INK);
  doc.text("Result Analysis", margin, 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text(`${exam.className} · ${exam.name} · Academic year ${exam.academicYear || "—"}`, margin, 54);
  doc.text(`Generated ${formatDate(new Date().toISOString())}`, width - margin, 54, { align: "right" });

  let y = 112;
  const stats = [
    ["Total students", overall.totalStudents],
    ["Appeared", overall.appeared],
    ["Passed", overall.passed],
    ["Failed", overall.failed],
    ["Distinction", overall.distinction],
    ["First class", overall.firstClass],
    ["Second class", overall.secondClass],
    ["Third class", overall.thirdClass],
    ["With backlogs", overall.withBacklogs],
    ["Pass %", `${number(overall.passPercentage)}%`],
    ["Result %", `${number(overall.resultPercentage)}%`],
    ["Average %", `${number(overall.averagePercentage)}%`],
  ];
  const cellWidth = (width - margin * 2) / 4;
  stats.forEach((stat, index) => {
    const column = index % 4;
    const row = Math.floor(index / 4);
    const x = margin + column * cellWidth;
    const cellY = y + row * 46;
    doc.setDrawColor(...RULE);
    doc.roundedRect(x, cellY, cellWidth - 8, 38, 5, 5);
    tableCell(doc, stat[0], x + 8, cellY + 14, { size: 7.5, color: MUTED });
    tableCell(doc, stat[1], x + 8, cellY + 30, { size: 12, bold: true });
  });
  y += Math.ceil(stats.length / 4) * 46 + 18;

  tableCell(doc, "Subject-wise performance", margin, y, { size: 11, bold: true });
  y += 10;
  const columns = [
    { label: "Subject", x: margin + 4, align: "left" },
    { label: "Teacher", x: 150, align: "left" },
    { label: "App.", x: 252, align: "center" },
    { label: "Pass", x: 298, align: "center" },
    { label: "Fail", x: 342, align: "center" },
    { label: "High", x: 388, align: "center" },
    { label: "Low", x: 430, align: "center" },
    { label: "Avg", x: 472, align: "center" },
    { label: "Pass %", x: 518, align: "center" },
    { label: "Dist.", x: width - margin - 4, align: "right" },
  ];
  doc.setFillColor(...ACCENT);
  doc.rect(margin, y, width - margin * 2, 20, "F");
  columns.forEach((column) => tableCell(doc, column.label, column.x, y + 13, { align: column.align, size: 7.5, bold: true, color: [255, 255, 255] }));
  y += 20;

  analysis.subjects.forEach((subject, index) => {
    if (index % 2 === 1) {
      doc.setFillColor(...PANEL);
      doc.rect(margin, y, width - margin * 2, 19, "F");
    }
    const values = [
      subject.name,
      subject.teacherName,
      subject.appeared,
      subject.passed,
      subject.failed,
      number(subject.highest),
      number(subject.lowest),
      number(subject.average),
      `${number(subject.passPercentage)}%`,
      subject.distinctionCount,
    ];
    columns.forEach((column, columnIndex) => tableCell(doc, values[columnIndex], column.x, y + 13, { align: column.align, size: 7.5 }));
    y += 19;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.3);
    doc.line(margin, y, width - margin, y);
  });

  y += 20;
  analysis.subjects.forEach((subject) => {
    if (y > A4.height - 90) {
      doc.addPage();
      y = 60;
    }
    tableCell(doc, `${subject.name}: ${number(subject.passPercentage)}% pass · distinction ${subject.distinctionCount} · toppers ${(subject.toppers || []).map((topper) => `${topper.studentName} (${number(topper.total)})`).join(", ") || "—"}`, margin, y, { size: 8, color: MUTED });
    y += 13;
  });

  return doc;
}

export function docToBlob(doc) {
  return doc.output("blob");
}

export function downloadDoc(doc, fileName) {
  doc.save(fileName);
}

export function downloadBytes(bytes, fileName) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function printBlob(blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      window.open(url, "_blank");
    }
    window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}

export { number as formatMark, formatDate };
