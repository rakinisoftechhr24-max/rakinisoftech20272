// Minimal Word (.docx) writer for institutional reports. A .docx is a zip of OOXML
// parts; this writes the four parts Word needs for a readable document, so the
// export needs no external binary and no cloud service.
import JSZip from "jszip";

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Control characters make Word refuse the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

function run(text, { bold = false, size = null, italics = false } = {}) {
  const props = [
    bold ? "<w:b/>" : "",
    italics ? "<w:i/>" : "",
    size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : "",
  ].join("");
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function paragraph(text, options = {}) {
  const spacing = options.after === undefined ? "" : `<w:spacing w:after="${options.after}"/>`;
  return `<w:p>${spacing ? `<w:pPr>${spacing}</w:pPr>` : ""}${run(text, options)}</w:p>`;
}

function heading(text, level = 1) {
  const size = level === 1 ? 32 : 26;
  return `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>${run(text, { bold: true, size })}</w:p>`;
}

function table(columns, rows, { maxRows = 400 } = {}) {
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`)
    .join("");
  const cell = (text, header = false) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${paragraph(text, { bold: header, size: 18 })}</w:tc>`;
  const headerRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${columns.map((column) => cell(column.label, true)).join("")}</w:tr>`;
  const bodyRows = rows.slice(0, maxRows)
    .map((row) => `<w:tr>${columns.map((column) => cell(row[column.key] ?? "")).join("")}</w:tr>`)
    .join("");
  const truncated = rows.length > maxRows
    ? paragraph(`Showing the first ${maxRows} of ${rows.length} rows. Export as XLSX for the full list.`, { italics: true })
    : "";
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${border}</w:tblBorders></w:tblPr>${headerRow}${bodyRows}</w:tbl>${truncated}`;
}

export async function buildDocx({ title, subtitle = "", metaLines = [], sections = [] } = {}) {
  const body = [
    heading(title, 1),
    subtitle ? paragraph(subtitle, { italics: true, size: 20 }) : "",
    ...metaLines.map((line) => paragraph(line, { size: 18, after: 40 })),
    ...sections.map((section) => [
      heading(section.heading, 2),
      ...(section.lines || []).map((line) => paragraph(line, { size: 20, after: 60 })),
      section.columns ? table(section.columns, section.rows || [], section.options) : "",
    ].join("")),
  ].join("");

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", document);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
