const A4 = { width: 595.28, height: 841.89 };
const INK = [17, 24, 39];
const MUTED = [100, 106, 122];
const RULE = [214, 219, 230];
const PANEL = [246, 247, 251];
const ACCENT = [63, 58, 168];

export const HALL_FIELD_LABELS = {
  institutionName: "Institution name",
  institutionAddress: "Institution address",
  examName: "Examination name",
  className: "Class",
  academicYear: "Academic year",
  studentName: "Student name",
  enrollmentNo: "Enrollment number",
  hallTicket: "Hall ticket number",
  centre: "Examination centre",
  issuedOn: "Issue date",
  "col.subject": "Table · subject column",
  "col.type": "Table · theory/practical column",
  "col.date": "Table · date column",
  "col.time": "Table · time column",
  "col.room": "Table · room column",
  "col.centre": "Table · centre column",
};

export const HALL_TABLE_KEYS = ["col.subject", "col.type", "col.date", "col.time", "col.room", "col.centre"];

export const HALL_FIELD_GROUPS = [
  { label: "Institution", keys: ["institutionName", "institutionAddress", "examName", "className", "academicYear"] },
  { label: "Student", keys: ["studentName", "enrollmentNo", "hallTicket", "centre", "issuedOn"] },
  { label: "Examination table columns", keys: HALL_TABLE_KEYS },
];

export const HALL_SAMPLE = {
  institution: { name: "Riverdale Academy", address: "12 Riverside Avenue · Pune" },
  examName: "Mid-Term Examination",
  className: "Grade 10 · A",
  academicYear: "2026-27",
  studentName: "Aarav Sharma",
  enrollmentNo: "RK20240081",
  number: "HT-GRADE10A-001",
  centre: "Main Hall · Block A",
  issuedAt: new Date().toISOString(),
  subjects: [
    { name: "Mathematics", theory: { date: "2027-03-17", startTime: "10:00", endTime: "13:00", room: "101", centre: "Main Hall" }, practical: null },
    { name: "Physics", theory: { date: "2027-03-18", startTime: "10:00", endTime: "13:00", room: "101", centre: "Main Hall" }, practical: { date: "2027-03-01", startTime: "10:00", endTime: "13:00", room: "Lab 2", centre: "Main Hall" } },
  ],
  backlog: [
    { name: "Chemistry", backlog: { date: "2027-03-21", startTime: "10:00", endTime: "13:00", room: "101", centre: "Main Hall" } },
  ],
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function slotTime(slot) {
  return slot ? `${slot.startTime}–${slot.endTime}` : "—";
}

export function hallTicketRows(ticket) {
  const rows = [];
  for (const subject of ticket.subjects || []) {
    if (subject.theory) {
      rows.push({ subject: subject.name, type: "Theory", date: subject.theory.date, time: slotTime(subject.theory), room: subject.theory.room || "—", centre: subject.theory.centre || ticket.centre || "—" });
    }
    if (subject.practical) {
      rows.push({ subject: subject.name, type: "Practical", date: subject.practical.date, time: slotTime(subject.practical), room: subject.practical.room || "—", centre: subject.practical.centre || ticket.centre || "—" });
    }
  }
  for (const subject of ticket.backlog || []) {
    if (!subject.backlog) continue;
    rows.push({ subject: subject.name, type: "Backlog", date: subject.backlog.date, time: slotTime(subject.backlog), room: subject.backlog.room || "—", centre: subject.backlog.centre || ticket.centre || "—" });
  }
  return rows;
}

function hallValue(key, ticket, institution) {
  switch (key) {
    case "institutionName": return institution?.name || "";
    case "institutionAddress": return institution?.address || "";
    case "examName": return ticket.examName || "";
    case "className": return ticket.className || "";
    case "academicYear": return ticket.academicYear || "";
    case "studentName": return ticket.studentName || "";
    case "enrollmentNo": return ticket.enrollmentNo || "";
    case "hallTicket": return ticket.number || "";
    case "centre": return ticket.centre || "";
    case "issuedOn": return formatDate(ticket.issuedAt || new Date().toISOString());
    default: return "";
  }
}

function hallCell(key, row) {
  switch (key) {
    case "col.subject": return row.subject;
    case "col.type": return row.type;
    case "col.date": return formatDate(row.date);
    case "col.time": return row.time;
    case "col.room": return row.room;
    case "col.centre": return row.centre;
    default: return "";
  }
}

export async function createHallTicketPdf(tickets, { institution } = {}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const width = A4.width;

  tickets.forEach((ticket, index) => {
    if (index > 0) doc.addPage();
    const school = institution || ticket.institution || {};

    doc.setFillColor(...PANEL);
    doc.rect(0, 0, width, 92, "F");
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(2);
    doc.line(0, 92, width, 92);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(...INK);
    doc.text(school.name || "Institution", margin, 38);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    if (school.address) doc.text(school.address, margin, 54);
    doc.text(`Academic year ${ticket.academicYear || "—"}`, width - margin, 38, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(...ACCENT);
    doc.text("HALL TICKET", width / 2, 74, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(ticket.examName || "Examination", width / 2, 88, { align: "center" });

    let y = 116;
    doc.setFillColor(...ACCENT);
    doc.roundedRect(width - margin - 150, y - 12, 150, 26, 4, 4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(`HT No. ${ticket.number}`, width - margin - 75, y + 5, { align: "center" });

    const details = [
      ["Student name", ticket.studentName, "Enrollment number", ticket.enrollmentNo],
      ["Class", ticket.className, "Examination", ticket.examName],
      ["Centre", ticket.centre || "—", "Issued on", formatDate(ticket.issuedAt)],
    ];
    const columnWidth = (width - margin * 2) / 2;
    doc.setFontSize(9.5);
    details.forEach((row, rowIndex) => {
      const lineY = y + 24 + rowIndex * 20;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text(row[0], margin, lineY);
      doc.text(row[2], margin + columnWidth, lineY);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...INK);
      doc.text(String(row[1] ?? "—"), margin + 88, lineY);
      doc.text(String(row[3] ?? "—"), margin + columnWidth + 88, lineY);
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.5);
      doc.line(margin, lineY + 5, width - margin, lineY + 5);
    });
    y += 24 + details.length * 20 + 14;

    const rows = hallTicketRows(ticket);
    const columns = [
      { label: "#", x: margin + 8, align: "left", width: 18 },
      { label: "Subject", x: margin + 30, align: "left", width: 150 },
      { label: "Type", x: 250, align: "left" },
      { label: "Date", x: 320, align: "left" },
      { label: "Time", x: 400, align: "left" },
      { label: "Room", x: 478, align: "left" },
      { label: "Centre", x: width - margin - 6, align: "right" },
    ];
    doc.setFillColor(...ACCENT);
    doc.rect(margin, y, width - margin * 2, 22, "F");
    columns.forEach((column) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(column.label, column.x, y + 15, { align: column.align });
    });
    y += 22;

    if (!rows.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text("The examination timetable is not published yet. Check the student panel for updates.", margin + 8, y + 16);
      y += 34;
    }

    rows.forEach((row, rowIndex) => {
      if (y > A4.height - 130) {
        doc.addPage();
        y = 60;
      }
      if (rowIndex % 2 === 0) {
        doc.setFillColor(250, 250, 253);
        doc.rect(margin, y, width - margin * 2, 20, "F");
      }
      doc.setFont("helvetica", row.type === "Backlog" ? "bold" : "normal");
      doc.setFontSize(8.8);
      doc.setTextColor(...INK);
      doc.text(String(rowIndex + 1), margin + 8, y + 14);
      doc.text(String(row.subject || "").slice(0, 30), margin + 30, y + 14);
      doc.text(row.type, 250, y + 14);
      doc.text(formatDate(row.date), 320, y + 14);
      doc.text(row.time, 400, y + 14);
      doc.text(String(row.room || "—").slice(0, 10), 478, y + 14);
      doc.text(String(row.centre || "—").slice(0, 22), width - margin - 6, y + 14, { align: "right" });
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.4);
      doc.line(margin, y + 20, width - margin, y + 20);
      y += 20;
    });

    y += 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text("Instructions to the candidate", margin, y);
    y += 14;
    const instructions = [
      "Carry this hall ticket and a photo identity card to every examination.",
      "Reach the examination centre at least 30 minutes before the start time.",
      "Backlog papers are listed separately and follow the same reporting rules.",
      "Any change in the timetable published by the examination office overrides this ticket.",
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    instructions.forEach((line) => {
      doc.text(`• ${line}`, margin, y);
      y += 12;
    });

    const footerY = A4.height - 70;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.6);
    doc.line(margin, footerY, margin + 150, footerY);
    doc.line(width - margin - 150, footerY, width - margin, footerY);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Controller of Examinations", margin + 75, footerY + 12, { align: "center" });
    doc.text("Student signature", width - margin - 75, footerY + 12, { align: "center" });
    doc.text(`Generated ${formatDate(new Date().toISOString())} · ${ticket.className}`, margin, A4.height - 24);
    doc.text("Valid only with a photo ID", width - margin, A4.height - 24, { align: "right" });
  });

  return doc.output("arraybuffer");
}

function dataUrlToBytes(dataUrl) {
  const base64 = String(dataUrl).split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function createTemplateHallTicketsPdf(tickets, template, { institution } = {}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const bytes = dataUrlToBytes(template.dataUrl);
  const source = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const pages = await out.copyPages(source, tickets.map(() => 0));
  const fields = template.fields || [];
  const scalars = fields.filter((field) => !field.key.startsWith("col."));
  const columns = fields.filter((field) => field.key.startsWith("col."));
  const rowHeight = Number(template.rowHeight) || 16;

  tickets.forEach((ticket, index) => {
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
      page.drawText(text, { x, y: height - field.y - size * 0.8, size, font: usedFont, color: rgb(0.07, 0.09, 0.15) });
    };
    for (const field of scalars) draw(hallValue(field.key, ticket, institution), field);
    if (columns.length) {
      const rows = hallTicketRows(ticket);
      rows.forEach((row, rowIndex) => {
        for (const column of columns) {
          const field = { ...column, y: column.y + rowIndex * rowHeight };
          if (field.y > height - 12) return;
          draw(hallCell(column.key, row), field);
        }
      });
    }
  });

  return out.save();
}
