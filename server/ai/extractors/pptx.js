import JSZip from "jszip";

function decodeEntities(text) {
  return String(text)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function slideText(xml) {
  const runs = [...String(xml).matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((match) => decodeEntities(match[1]));
  return runs
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

// One slide is one page. The first text run is normally the slide title, which
// becomes the section name used in citations.
export async function extractPptxPages(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const slides = Object.keys(zip.files)
    .map((name) => {
      const match = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return match ? { name, number: Number(match[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.number - b.number);

  const pages = [];
  for (const slide of slides) {
    const xml = await zip.files[slide.name].async("string");
    const text = slideText(xml);
    if (!text) continue;
    const firstRun = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)][0];
    const heading = firstRun ? decodeEntities(firstRun[1]).trim().slice(0, 120) : null;
    pages.push({ number: slide.number, text, heading: heading && heading !== text ? heading : null });
  }
  return pages;
}
