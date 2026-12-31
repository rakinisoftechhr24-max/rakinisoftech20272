// Chapter detection for documents that carry no heading styles. A teacher's Word
// file or plain-text notes often mark chapters as "Chapter 1: ...", "Unit 2 ..." or
// "Topic: ..." in ordinary paragraphs; mammoth and the markdown reader only see
// styled headings, so those files arrive as one section and every citation points
// at page 1. This splits on the marker lines instead.
const CHAPTER_LINE = /^\s*(chapter|unit|module|topic|lesson)\s*[-:.]?\s*([0-9]{1,2}|[ivxlcdm]{1,6})?\s*[-:.]?\s*(.{0,90})$/i;
const NUMBERED_TITLE = /^\s*([0-9]{1,2})\.\s+([A-Z][^.!?]{2,80})$/;

export function chapterTitle(line) {
  const trimmed = String(line || "").trim();
  if (trimmed.length < 3 || trimmed.length > 110) return null;
  const chapter = trimmed.match(CHAPTER_LINE);
  if (chapter) {
    const label = `${chapter[1][0].toUpperCase()}${chapter[1].slice(1).toLowerCase()}`;
    const number = chapter[2] ? ` ${chapter[2]}` : "";
    const title = (chapter[3] || "").replace(/^[-:.\s]+/, "").trim();
    return title ? `${label}${number}: ${title}` : `${label}${number}`;
  }
  const numbered = trimmed.match(NUMBERED_TITLE);
  if (numbered) return `${numbered[1]}. ${numbered[2].trim()}`;
  return null;
}

// Returns null when the text has no chapter markers, so the caller keeps the
// single-section result rather than inventing structure.
export function splitChapters(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const sections = [];
  let heading = null;
  let buffer = [];
  const flush = () => {
    const body = buffer.join("\n").trim();
    if (body) sections.push({ heading, text: body });
    buffer = [];
  };
  for (const line of lines) {
    const title = chapterTitle(line);
    if (title) {
      flush();
      heading = title;
    } else {
      buffer.push(line);
    }
  }
  flush();
  const withHeading = sections.filter((section) => section.heading);
  if (withHeading.length < 2) return null;
  return sections.map((section, index) => ({ number: index + 1, text: section.text, heading: section.heading }));
}
