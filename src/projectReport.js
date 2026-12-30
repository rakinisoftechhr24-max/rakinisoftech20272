import { keywordsFor } from "./handwriting/codeAssist.js";

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = { top: 58, right: 46, bottom: 56, left: 46 };
const COLORS = {
  ink: [17, 24, 39],
  muted: [107, 114, 128],
  rule: [226, 232, 240],
  panel: [248, 250, 252],
  accent: [79, 70, 229],
  keyword: [109, 40, 217],
  string: [4, 120, 87],
  comment: [107, 114, 128],
  number: [180, 83, 9],
};

const LANGUAGE_LABELS = {
  c: "C", cpp: "C++", java: "Java", python: "Python", javascript: "JavaScript",
  typescript: "TypeScript", kotlin: "Kotlin", php: "PHP", csharp: "C#", go: "Go",
  rust: "Rust", ruby: "Ruby", bash: "Bash", sql: "SQL", lua: "Lua", perl: "Perl",
  swift: "Swift", dart: "Dart", r: "R",
};

export function languageLabel(id) {
  return LANGUAGE_LABELS[id] || id || "Source";
}

function tokenise(line, languageId) {
  const keywords = new Set(keywordsFor(languageId).map((word) => word.toLowerCase()));
  const pattern = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\/\/.*$|#.*$)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;
  const segments = [];
  let cursor = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > cursor) segments.push({ text: line.slice(cursor, match.index), color: COLORS.ink });
    if (match[1]) segments.push({ text: match[1], color: COLORS.string });
    else if (match[2]) segments.push({ text: match[2], color: COLORS.comment });
    else if (match[3]) segments.push({ text: match[3], color: COLORS.number });
    else if (match[4]) {
      const isKeyword = keywords.has(match[4].toLowerCase());
      segments.push({ text: match[4], color: isKeyword ? COLORS.keyword : COLORS.ink });
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < line.length) segments.push({ text: line.slice(cursor), color: COLORS.ink });
  return segments.length ? segments : [{ text: "", color: COLORS.ink }];
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function buildReportModel({
  title,
  description,
  language,
  author,
  role,
  code,
  output,
  createdAt,
  projectId,
}) {
  return {
    title: (title || "Untitled project").trim(),
    description: (description || "").trim(),
    language: languageLabel(language),
    languageId: language,
    author: author || "Rakini member",
    role: role === "Teacher" ? "Teacher" : role === "Student" ? "Student" : "Member",
    code: code || "",
    output: output || null,
    createdAt,
    projectId,
    generatedAt: new Date().toISOString(),
  };
}

function drawHeader(doc, model, pageNumber, totalPages) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.accent);
  doc.text("PROGRAMMING PROJECT REPORT", MARGIN.left, 30);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.muted);
  const heading = model.title.length > 52 ? `${model.title.slice(0, 52)}…` : model.title;
  doc.text(heading, PAGE.width - MARGIN.right, 30, { align: "right" });
  doc.setDrawColor(...COLORS.rule);
  doc.setLineWidth(0.7);
  doc.line(MARGIN.left, 36, PAGE.width - MARGIN.right, 36);

  doc.setFontSize(8);
  doc.setTextColor(...COLORS.muted);
  doc.text(`${model.author} · ${model.role}`, MARGIN.left, PAGE.height - 30);
  doc.text(`Page ${pageNumber} of ${totalPages}`, PAGE.width - MARGIN.right, PAGE.height - 30, { align: "right" });
}

function sectionTitle(doc, text, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(text, MARGIN.left, y);
  doc.setDrawColor(...COLORS.accent);
  doc.setLineWidth(1.4);
  doc.line(MARGIN.left, y + 4, MARGIN.left + 26, y + 4);
  return y + 20;
}

export async function createProjectPdf(model) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const contentWidth = PAGE.width - MARGIN.left - MARGIN.right;
  let y = MARGIN.top + 6;

  const ensureSpace = (needed) => {
    if (y + needed <= PAGE.height - MARGIN.bottom) return;
    doc.addPage();
    y = MARGIN.top + 6;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.ink);
  doc.text("Programming Project Report", MARGIN.left, y + 8);
  y += 20;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.muted);
  doc.text(`${model.role} project documentation`, MARGIN.left, y + 6);
  y += 26;

  doc.setDrawColor(...COLORS.rule);
  doc.setLineWidth(0.8);
  doc.line(MARGIN.left, y, PAGE.width - MARGIN.right, y);
  y += 18;

  const meta = [
    ["Project name", model.title],
    ["Programming language", model.language],
    ["Author", `${model.author} (${model.role})`],
    ["Created", formatDate(model.createdAt)],
    ["Report generated", formatDate(model.generatedAt)],
  ];
  doc.setFontSize(9.5);
  for (const [label, value] of meta) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLORS.muted);
    doc.text(label, MARGIN.left, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.ink);
    const lines = doc.splitTextToSize(String(value), contentWidth - 130);
    doc.text(lines, MARGIN.left + 130, y);
    y += 14 * lines.length + 3;
  }

  if (model.description) {
    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.muted);
    doc.text("Description", MARGIN.left, y);
    y += 13;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.ink);
    for (const line of doc.splitTextToSize(model.description, contentWidth)) {
      ensureSpace(13);
      doc.text(line, MARGIN.left, y);
      y += 12.5;
    }
  }

  y += 14;
  ensureSpace(60);
  y = sectionTitle(doc, "Source Code", y);
  const codeLines = (model.code || "// No source code saved.").replace(/\r/g, "").split("\n");
  doc.setFont("courier", "normal");
  doc.setFontSize(8.4);
  const charWidth = doc.getTextWidth("M");
  const gutter = 26;
  const codeWidth = contentWidth - gutter - 8;
  const maxChars = Math.max(20, Math.floor(codeWidth / charWidth));

  for (let index = 0; index < codeLines.length; index += 1) {
    const raw = codeLines[index].replace(/\t/g, "    ");
    const chunks = [];
    for (let start = 0; start < Math.max(1, raw.length); start += maxChars) {
      chunks.push(raw.slice(start, start + maxChars));
    }
    ensureSpace(12 * chunks.length + 4);
    doc.setTextColor(...COLORS.muted);
    doc.setFont("courier", "normal");
    doc.text(String(index + 1).padStart(3, " "), MARGIN.left, y);
    let x = MARGIN.left + gutter;
    for (const chunk of chunks) {
      for (const segment of tokenise(chunk, model.languageId)) {
        doc.setTextColor(...segment.color);
        doc.text(segment.text, x, y);
        x += doc.getTextWidth(segment.text);
      }
      y += 11.4;
      x = MARGIN.left + gutter;
    }
  }

  y += 12;
  ensureSpace(70);
  y = sectionTitle(doc, "Program Execution Output", y);
  const stdout = model.output?.stdout?.trim();
  const stderr = model.output?.stderr?.trim();
  const build = model.output?.buildOutput?.trim();

  const outputBlock = (text, { tone = "normal" } = {}) => {
    const lines = (text || "").replace(/\r/g, "").split("\n");
    doc.setFont("courier", "normal");
    doc.setFontSize(8.6);
    const width = doc.getTextWidth("M");
    const chars = Math.max(20, Math.floor((contentWidth - 18) / width));
    const rendered = lines.flatMap((line) => {
      const wrapped = [];
      for (let start = 0; start < Math.max(1, line.length); start += chars) {
        wrapped.push(line.slice(start, start + chars));
      }
      return wrapped;
    });
    for (const line of rendered) {
      ensureSpace(15);
      doc.setFillColor(...(tone === "error" ? [254, 242, 242] : COLORS.panel));
      doc.rect(MARGIN.left, y - 8.5, contentWidth, 13, "F");
      doc.setTextColor(...(tone === "error" ? [153, 27, 27] : COLORS.ink));
      doc.text(line || " ", MARGIN.left + 9, y);
      y += 13;
    }
  };

  if (stdout) {
    outputBlock(stdout);
  } else if (!stderr && !build) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.muted);
    doc.text("No execution output recorded for this project.", MARGIN.left, y);
    y += 16;
  }

  if (build) {
    y += 8;
    ensureSpace(40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text("Compiler and execution log", MARGIN.left, y);
    y += 12;
    outputBlock(build, { tone: "error" });
  }
  if (stderr) {
    y += 8;
    ensureSpace(40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text("Error report", MARGIN.left, y);
    y += 12;
    outputBlock(stderr, { tone: "error" });
  }

  if (model.output?.exitCode !== null && model.output?.exitCode !== undefined) {
    ensureSpace(20);
    y += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.muted);
    const ran = model.output.ranAt ? ` · ran ${formatDate(model.output.ranAt)}` : "";
    doc.text(`Exit code ${model.output.exitCode}${ran}`, MARGIN.left, y);
    y += 16;
  }

  ensureSpace(40);
  y += 10;
  doc.setDrawColor(...COLORS.rule);
  doc.line(MARGIN.left, y, PAGE.width - MARGIN.right, y);
  y += 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.muted);
  doc.text("End of Project Report", PAGE.width / 2, y, { align: "center" });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawHeader(doc, model, page, totalPages);
  }

  return doc;
}

function safeFileName(title) {
  const cleaned = title.replace(/[^a-z0-9\-_ ]/gi, "").trim().replace(/\s+/g, "-").toLowerCase();
  return `${cleaned || "project"}-report.pdf`;
}

export async function downloadProjectPdf(model) {
  const doc = await createProjectPdf(model);
  doc.save(safeFileName(model.title));
}

export async function printProjectPdf(model) {
  const doc = await createProjectPdf(model);
  const blobUrl = doc.output("bloburl");
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = blobUrl;
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      window.open(blobUrl, "_blank");
    }
    window.setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}
