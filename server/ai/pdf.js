// Page-by-page PDF text extraction with an OCR fallback for scanned pages. A page
// that carries no text layer is rendered to an image and read by the same OCR worker
// the image upload uses, so a photographed textbook chapter is not silently empty.
import { mkdir } from "node:fs/promises";
import path from "node:path";

let pdfjsPromise = null;
let canvasPromise = null;

async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").catch(() => null);
  }
  return pdfjsPromise;
}

// pdf.js in Node needs the DOM geometry primitives a browser provides. The native
// canvas package supplies them without a system Cairo install.
async function loadCanvas() {
  if (!canvasPromise) {
    canvasPromise = import("@napi-rs/canvas").catch(() => null);
  }
  return canvasPromise;
}

async function ensureGlobals() {
  const canvas = await loadCanvas();
  if (!canvas) return null;
  globalThis.DOMMatrix = globalThis.DOMMatrix || canvas.DOMMatrix;
  globalThis.ImageData = globalThis.ImageData || canvas.ImageData;
  globalThis.Path2D = globalThis.Path2D || canvas.Path2D;
  return canvas;
}

export async function extractPdfPages(buffer, { ocr = true, maxOcrPages = 12, onProgress = null } = {}) {
  const pdfjs = await loadPdfjs();
  if (!pdfjs) {
    const error = new Error("PDF text extraction is unavailable on this server.");
    error.statusCode = 503;
    throw error;
  }
  const canvas = ocr ? await ensureGlobals() : null;
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;

  const pages = [];
  const limit = Math.min(document.numPages, 400);
  let ocrPages = 0;
  let ocrError = null;

  for (let number = 1; number <= limit; number += 1) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();
    let text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim();

    // A scanned page has almost no text layer. Render it and read it with OCR while
    // the page budget lasts; a page that fails OCR is reported, not faked.
    if (ocr && canvas && text.length < 40 && ocrPages < maxOcrPages) {
      try {
        const viewport = page.getViewport({ scale: 2 });
        const surface = canvas.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        const context = surface.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, surface.width, surface.height);
        await page.render({ canvasContext: context, viewport, canvas: surface }).promise;
        const { extractImageText } = await import("./extractors/image.js");
        const result = await extractImageText(surface.toBuffer("image/png"));
        if (result.text && result.text.length > text.length) {
          text = result.text;
          ocrPages += 1;
          pages.push({ number, text, ocr: true, ocrConfidence: result.confidence });
          onProgress?.({ page: number, pages: limit, ocr: true });
          page.cleanup();
          continue;
        }
      } catch (error) {
        ocrError = error.message;
      }
    }

    if (text) pages.push({ number, text });
    onProgress?.({ page: number, pages: limit, ocr: false });
    page.cleanup();
  }
  await document.cleanup?.();
  pages.ocrPages = ocrPages;
  pages.ocrError = ocrError;
  return pages;
}

export const OCR_CACHE_DIR = path.join(process.cwd(), "server", "data", "ai", "ocr-cache");

export async function ensureOcrCache() {
  await mkdir(OCR_CACHE_DIR, { recursive: true });
}
