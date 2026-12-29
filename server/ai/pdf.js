let pdfjsPromise = null;

async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").catch(() => null);
  }
  return pdfjsPromise;
}

export async function extractPdfPages(buffer) {
  const pdfjs = await loadPdfjs();
  if (!pdfjs) {
    const error = new Error("PDF text extraction is unavailable on this server.");
    error.statusCode = 503;
    throw error;
  }
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;

  const pages = [];
  const limit = Math.min(document.numPages, 400);
  for (let number = 1; number <= limit; number += 1) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim();
    if (text) pages.push({ number, text });
    page.cleanup();
  }
  await document.cleanup?.();
  return pages;
}
