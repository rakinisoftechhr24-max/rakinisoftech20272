import path from "node:path";
import { createWorker } from "tesseract.js";

const LANG_PATH = path.join(process.cwd(), "public", "tesseract");
const CACHE_PATH = path.join(process.cwd(), "server", "data", "ai", "ocr-cache");

let workerPromise = null;
let queue = Promise.resolve();

function worker() {
  if (!workerPromise) {
    workerPromise = createWorker("eng", 1, {
      langPath: LANG_PATH,
      cachePath: CACHE_PATH,
      gzip: true,
      logger: () => {},
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

// One worker is reused across requests (start-up costs about a second), and calls
// are serialised because a tesseract worker handles one image at a time.
export function extractImageText(buffer) {
  const task = queue.then(async () => {
    const instance = await worker();
    const { data } = await instance.recognize(Buffer.from(buffer));
    const text = String(data.text || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return { text, confidence: Math.round(data.confidence || 0) };
  });
  queue = task.catch(() => {});
  return task;
}

export async function shutdownOcr() {
  if (!workerPromise) return;
  try {
    const instance = await workerPromise;
    await instance.terminate();
  } catch {
    // A failed worker has nothing to terminate.
  }
  workerPromise = null;
}
