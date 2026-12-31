// Legacy Word (.doc) text extraction. A .doc is an OLE compound file with no
// documented plain-text layout, so this reads printable runs and keeps the ones that
// look like prose. The result is labelled as low-confidence: a scanned or heavily
// formatted .doc should be saved as .docx, and the upload says so rather than
// pretending the text is complete.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;

function printableRuns(text) {
  return (text.match(/[\x20-\x7E\u00A0-\u024F\r\n\t]{24,}/g) || [])
    .map((run) => run.replace(/\r/g, "\n").replace(/[ \t]{2,}/g, " ").trim())
    .filter((run) => {
      const words = run.split(/\s+/).filter((word) => /[A-Za-z\u00C0-\u024F]{2,}/.test(word));
      if (words.length < 4) return false;
      const letters = (run.match(/[A-Za-z\u00C0-\u024F]/g) || []).length;
      return letters / run.length > 0.55;
    });
}

function score(runs) {
  return runs.reduce((sum, run) => sum + (run.match(/[A-Za-z]{3,}/g) || []).length, 0);
}

export function extractDocText(buffer) {
  const latin = printableRuns(buffer.toString("latin1").replace(CONTROL, " "));
  const utf16 = printableRuns(buffer.toString("utf16le").replace(CONTROL, " "));
  const chosen = score(utf16) > score(latin) ? utf16 : latin;
  const lines = [];
  for (const run of chosen) {
    for (const line of run.split(/\n+/)) {
      const cleaned = line.replace(/\s+/g, " ").trim();
      if (cleaned.length < 12) continue;
      if (/^[\W\d_]+$/.test(cleaned)) continue;
      if (!lines.includes(cleaned)) lines.push(cleaned);
    }
  }
  return lines.join("\n").trim();
}

export function extractDocPages(buffer) {
  const text = extractDocText(buffer);
  if (text.length < 200) {
    const error = new Error("This .doc file could not be read reliably. Save it as .docx or PDF and upload again.");
    error.statusCode = 422;
    throw error;
  }
  // .doc has no reliable page boundaries, so pages are fixed-size text windows.
  const pages = [];
  const size = 2600;
  for (let index = 0, page = 1; index < text.length; index += size, page += 1) {
    pages.push({ number: page, text: text.slice(index, index + size), heading: null });
  }
  return pages;
}
