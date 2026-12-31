import mammoth from "mammoth";
import { splitChapters } from "./sections.js";

const HEADING = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;

function stripTags(html) {
  return String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|tr|div|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// DOCX has no fixed pagination, so each heading starts a section and the section
// index is used as the page number. The heading is kept for citations.
export async function extractDocxPages(buffer) {
  const { value: html } = await mammoth.convertToHtml({ buffer });
  if (!html || !html.trim()) return [];

  const sections = [];
  let cursor = 0;
  let heading = null;
  let match;
  HEADING.lastIndex = 0;
  while ((match = HEADING.exec(html)) !== null) {
    const before = stripTags(html.slice(cursor, match.index));
    if (before) sections.push({ heading, text: before });
    heading = stripTags(match[2]) || heading;
    cursor = match.index + match[0].length;
  }
  const tail = stripTags(html.slice(cursor));
  if (tail) sections.push({ heading, text: tail });

  const pages = sections
    .filter((section) => section.text.trim().length > 0)
    .map((section, index) => ({ number: index + 1, text: section.text, heading: section.heading }));
  // A Word file written without heading styles still says "Chapter 1" in the text.
  if (pages.length <= 1) {
    const chapters = splitChapters(pages[0]?.text || stripTags(html));
    if (chapters) return chapters;
  }
  return pages.length ? pages : [{ number: 1, text: stripTags(html), heading: null }];
}
