import { extractDocxPages } from "./docx.js";
import { extractPptxPages } from "./pptx.js";
import { extractImageText } from "./image.js";
import { extractTextPages } from "./text.js";
import { transcribeAudio } from "./audio.js";
import { extractDocPages } from "./doc.js";
import { extractPdfPages } from "../pdf.js";

export const SOURCE_TYPES = ["text", "markdown", "csv", "pdf", "doc", "docx", "ppt", "pptx", "image", "audio"];

const EXTENSIONS = {
  pdf: "pdf",
  doc: "doc",
  docx: "docx",
  ppt: "ppt",
  pptx: "pptx",
  md: "markdown",
  markdown: "markdown",
  csv: "csv",
  txt: "text",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  webm: "audio",
  ogg: "audio",
};

export function sourceTypeFor({ sourceType, filename = "", mimeType = "" }) {
  if (sourceType && SOURCE_TYPES.includes(sourceType)) return sourceType;
  const extension = String(filename).toLowerCase().split(".").pop();
  if (EXTENSIONS[extension]) return EXTENSIONS[extension];
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.includes("pdf")) return "pdf";
  if (mimeType === "application/msword") return "doc";
  if (mimeType.includes("wordprocessingml")) return "docx";
  if (mimeType.includes("presentationml")) return "pptx";
  return "text";
}

export async function extractDocument({ buffer, sourceType, filename, mimeType, text }) {
  const type = sourceTypeFor({ sourceType, filename, mimeType });
  // A raw upload arrives as a buffer, so text-like formats decode it here rather
  // than requiring the caller to pass `text` as well.
  const plain = typeof text === "string" && text.length
    ? text
    : buffer && ["text", "markdown", "csv"].includes(type)
      ? Buffer.from(buffer).toString("utf8")
      : text;
  switch (type) {
    case "pdf": {
      const pages = await extractPdfPages(buffer);
      return {
        sourceType: "pdf",
        pages,
        metadata: {
          extractor: "pdfjs",
          ocrPages: pages.ocrPages || 0,
          ocrError: pages.ocrError || null,
          scanned: (pages.ocrPages || 0) > 0,
        },
      };
    }
    case "doc": {
      const pages = extractDocPages(buffer);
      return {
        sourceType: "doc",
        pages,
        metadata: { extractor: "doc-heuristic", lowConfidence: true, notes: "Legacy .doc read by text extraction; save as .docx for exact formatting." },
      };
    }
    case "docx":
      return { sourceType: "docx", pages: await extractDocxPages(buffer), metadata: { extractor: "mammoth" } };
    // A .ppt is the same OLE container as a .doc, so the printable-run reader is the
    // only key-free option. It is labelled low confidence and the upload says to
    // re-save as .pptx rather than pretending the slide text is complete.
    case "ppt": {
      const pages = extractDocPages(buffer);
      if (!pages.length) {
        const error = new Error("No readable text was found in this .ppt. Save it as .pptx and upload again.");
        error.statusCode = 422;
        throw error;
      }
      return {
        sourceType: "ppt",
        pages,
        metadata: { extractor: "ppt-heuristic", lowConfidence: true, notes: "Legacy .ppt read by text extraction; save as .pptx for exact slide text." },
      };
    }
    case "pptx":
      return { sourceType: "pptx", pages: await extractPptxPages(buffer), metadata: { extractor: "jszip" } };
    case "image": {
      const { text: ocrText, confidence } = await extractImageText(buffer);
      if (!ocrText) {
        const error = new Error("No readable text was found in the image. Try a sharper photo or paste the text.");
        error.statusCode = 422;
        throw error;
      }
      return {
        sourceType: "image",
        pages: [{ number: 1, text: ocrText, heading: null }],
        metadata: { extractor: "tesseract", ocrConfidence: confidence },
      };
    }
    case "audio": {
      const { text: transcript } = await transcribeAudio(buffer, { filename, mimeType });
      return {
        sourceType: "audio",
        pages: [{ number: 1, text: transcript, heading: null }],
        metadata: { extractor: "provider-transcription" },
      };
    }
    case "markdown":
      return { sourceType: "markdown", pages: extractTextPages(plain, { sourceType: "markdown" }), metadata: { extractor: "markdown" } };
    case "csv":
      return { sourceType: "csv", pages: extractTextPages(plain, { sourceType: "csv" }), metadata: { extractor: "csv" } };
    default:
      return { sourceType: "text", pages: extractTextPages(plain, { sourceType: "text" }), metadata: { extractor: "text" } };
  }
}
