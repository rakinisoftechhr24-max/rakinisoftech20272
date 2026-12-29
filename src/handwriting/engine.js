import { createWorker } from "tesseract.js";
import { deskew, groupLines, groupWords, renderStrokes } from "./preprocess.js";

const ASSET_ROOT = "/tesseract";
const BOARD = { width: 1000, height: 430 };

let workerPromise = null;
let activeProgress = null;

function report(status, progress) {
  activeProgress?.({ status, progress: Math.max(0, Math.min(1, progress || 0)) });
}

// `npm run setup:ocr` copies these out of node_modules and the folder is not
// committed, so probe first: creating the worker without them fails inside the
// worker itself, where the error escapes as an uncaught page error.
async function workerAssetsPresent() {
  try {
    const response = await fetch(`${ASSET_ROOT}/worker.min.js`, { method: "HEAD" });
    // The dev server answers unknown paths with the HTML shell and a 200, so
    // the content type is what actually tells us the worker is there.
    return response.ok && (response.headers.get("content-type") || "").includes("javascript");
  } catch {
    return false;
  }
}

function getWorker() {
  if (!workerPromise) {
    workerPromise = workerAssetsPresent()
      .then((present) => {
        if (!present) throw new Error("Handwriting OCR assets are missing. Run `npm run setup:ocr`, then reload.");
        return createWorker("eng", 1, {
          workerPath: `${ASSET_ROOT}/worker.min.js`,
          corePath: `${ASSET_ROOT}/core`,
          langPath: ASSET_ROOT,
          gzip: true,
          logger: (message) => {
            if (message.status === "recognizing text") report("reading", message.progress);
            else if (message.status === "loading language traineddata") report("loading", message.progress);
          },
        });
      })
      .catch((error) => {
        workerPromise = null;
        throw error;
      });
  }
  return workerPromise;
}

export function handwritingAssetsPresent() {
  return typeof window !== "undefined" && typeof Worker !== "undefined";
}

export async function prepareEngine() {
  try {
    await getWorker();
    return true;
  } catch {
    return false;
  }
}

async function readCanvas(worker, canvas, pageSegMode) {
  await worker.setParameters({
    tessedit_pageseg_mode: String(pageSegMode),
    user_defined_dpi: "300",
    preserve_interword_spaces: "1",
  });
  const { data } = await worker.recognize(canvas);
  return {
    text: (data.text || "").replace(/\s+/g, " ").trim(),
    confidence: Number.isFinite(data.confidence) ? data.confidence : 0,
  };
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

// Two renderings of the same ink: the thin one keeps pen detail, the thick one
// survives light pen pressure and low-resolution touch screens.
function renderVariants(strokes, { padding = 22 } = {}) {
  return [
    renderStrokes(strokes, { ...BOARD, scale: 3, padding, strokeWidth: 2.4 }),
    renderStrokes(strokes, { ...BOARD, scale: 3, padding, strokeWidth: 4.2 }),
  ];
}

async function readBest(worker, strokes, modes, options) {
  let best = { text: "", confidence: 0 };
  for (const canvas of renderVariants(strokes, options)) {
    if (!canvas) continue;
    for (const mode of modes) {
      const reading = await readCanvas(worker, canvas, mode);
      if (reading.text && reading.confidence > best.confidence) best = reading;
    }
  }
  return best;
}

// Isolated words are read far more reliably than full lines: Tesseract's line
// models misread pen strokes as dashes, while single-word recognition keeps
// the letters. Words are recognised one by one and joined with single spaces.
async function readLine(worker, line, options) {
  const words = groupWords(line.strokes);
  if (words.length > 1) {
    const readings = [];
    for (const word of words) {
      readings.push(await readBest(worker, word.strokes, [8], { padding: 20 }));
    }
    const joined = readings.map((reading) => reading.text).filter(Boolean).join(" ");
    const confidence = average(readings.map((reading) => reading.confidence));
    if (joined && confidence >= options.lineFallbackBelow) {
      return { text: joined, confidence: Math.round(confidence) };
    }
    const whole = await readBest(worker, line.strokes, [13, 8], { padding: 22 });
    if (whole.text && whole.confidence > confidence) {
      return { text: whole.text, confidence: Math.round(whole.confidence) };
    }
    return { text: joined, confidence: Math.round(confidence) };
  }

  const reading = await readBest(worker, line.strokes, [8, 13], { padding: 22 });
  return { text: reading.text, confidence: Math.round(reading.confidence) };
}

function indentation(line, origin, unit) {
  if (!unit) return 0;
  const offset = line.box.x0 - origin;
  if (offset < unit * 0.8) return 0;
  const levels = Math.round(offset / (unit * 2));
  return Math.max(0, Math.min(3, levels)) * 4;
}

/**
 * Recognises every line of ink independently. Words are never rewritten: the
 * text that leaves this function is what the recogniser read, plus indentation
 * inferred from the geometry of the ink.
 */
export async function recognizeInk(strokes, {
  onProgress,
  lineFallbackBelow = 55,
} = {}) {
  if (!strokes.length) {
    return { ok: false, empty: true, lines: [], code: "", confidence: 0 };
  }

  activeProgress = onProgress;
  try {
    const worker = await getWorker();
    const straightened = deskew(strokes);
    const lines = groupLines(straightened);
    const left = Math.min(...lines.map((line) => line.box.x0));
    const heights = lines.map((line) => line.box.height).filter((height) => height > 0);
    const unit = heights.length ? heights.sort((a, b) => a - b)[Math.floor(heights.length / 2)] : 0.05;

    const results = [];
    for (let index = 0; index < lines.length; index += 1) {
      report("reading", index / Math.max(1, lines.length));
      const reading = await readLine(worker, lines[index], { lineFallbackBelow });
      results.push({
        index,
        text: reading.text,
        confidence: reading.confidence,
        indent: indentation(lines[index], left, unit),
        blankBefore: lines[index].blankBefore,
      });
    }
    report("done", 1);

    const readable = results.filter((line) => line.text.trim());
    const code = readable
      .map((line) => `${" ".repeat(line.indent)}${line.text}`.replace(/\s+$/, ""))
      .reduce((all, line, index) => {
        if (readable[index].blankBefore && all.length) all.push("");
        all.push(line);
        return all;
      }, [])
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    return {
      ok: Boolean(code),
      empty: !readable.length,
      lines: readable,
      code,
      confidence: Math.round(average(readable.map((line) => line.confidence))),
    };
  } catch (error) {
    return {
      ok: false,
      error: "The handwriting engine could not start. Run `npm run setup:ocr` so public/tesseract is populated.",
      detail: String(error?.message || error),
      lines: [],
      code: "",
      confidence: 0,
    };
  } finally {
    activeProgress = null;
  }
}

/** Whole-image recognition for screenshots and photos of code. */
export async function recognizeImage(canvas, { onProgress } = {}) {
  if (!canvas) return { ok: false, error: "No image to read." };
  activeProgress = onProgress;
  try {
    const worker = await getWorker();
    await worker.setParameters({
      tessedit_pageseg_mode: "6",
      user_defined_dpi: "300",
      preserve_interword_spaces: "1",
    });
    const { data } = await worker.recognize(canvas);
    const lines = (data.text || "").split("\n").map((line) => line.replace(/\s+$/, ""));
    const code = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    return {
      ok: Boolean(code),
      code,
      confidence: Math.round(data.confidence || 0),
      lines: lines
        .map((text, index) => ({ index, text, confidence: Math.round(data.confidence || 0), indent: 0 }))
        .filter((line) => line.text.trim()),
    };
  } catch (error) {
    return { ok: false, error: "The handwriting engine could not start.", detail: String(error?.message || error) };
  } finally {
    activeProgress = null;
  }
}
