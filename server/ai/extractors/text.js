// Plain text and Markdown share one extractor. Markdown headings become section
// names, which is what gives citations a section and improves retrieval.
export function extractTextPages(text, { sourceType = "text" } = {}) {
  const clean = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  const pages = [];
  let heading = null;
  let buffer = [];
  const flush = () => {
    const body = buffer.join("\n").trim();
    if (body) pages.push({ number: pages.length + 1, text: body, heading });
    buffer = [];
  };
  for (const line of clean.split("\n")) {
    const match = sourceType === "markdown" ? line.match(/^(#{1,3})\s+(.{2,160})$/) : null;
    if (match) {
      flush();
      heading = match[2].trim();
    } else {
      buffer.push(line);
    }
  }
  flush();
  return pages.length ? pages : [{ number: 1, text: clean, heading: null }];
}
