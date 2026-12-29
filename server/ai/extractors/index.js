import { extractDocxPages } from "./docx.js";
import { extractPptxPages } from "./pptx.js";
import { extractImageText } from "./image.js";
import { extractTextPages } from "./text.js";
import { transcribeAudio } from "./audio.js";
import { extractPdfPages } from "../pdf.js";

export const SOURCE_TYPES = ["text", "markdown", "csv", "pdf", "docx", "pptx", "image", "audio"];

const EXTENSIONS = {
  pdf: "pdf",
  docx: "docx",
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
  if (mimeType.includes("wordprocessingml")) return "docx";
  if (mimeType.includes("presentationml")) return "pptx";
  return "text";
}

export async function extractDocument({ buffer, sourceType, filename, mimeType, text }) {
  const type = sourceTypeFor({ sourceType, filename, mimeType });
  switch (type) {
    case "pdf":
      return { sourceType: "pdf", pages: await extractPdfPages(buffer), metadata: { extractor: "pdfjs" } };
    case "docx":
      return { sourceType: "docx", pages: await extractDocxPages(buffer), metadata: { extractor: "mammoth" } };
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
      return { sourceType: "markdown", pages: extractTextPages(text, { sourceType: "markdown" }), metadata: { extractor: "markdown" } };
    case "csv":
      return { sourceType: "csv", pages: extractTextPages(text, { sourceType: "csv" }), metadata: { extractor: "csv" } };
    default:
      return { sourceType: "text", pages: extractTextPages(text, { sourceType: "text" }), metadata: { extractor: "text" } };
  }
}
