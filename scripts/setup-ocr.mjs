import { copyFile, mkdir, access, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const target = path.join(root, "public/tesseract");
const coreTarget = path.join(target, "core");

const CORE_FILES = [
  "tesseract-core-lstm.wasm",
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm",
  "tesseract-core-simd-lstm.wasm.js",
];

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(coreTarget, { recursive: true });

  await copyFile(
    path.join(root, "node_modules/tesseract.js/dist/worker.min.js"),
    path.join(target, "worker.min.js"),
  );
  for (const file of CORE_FILES) {
    await copyFile(path.join(root, "node_modules/tesseract.js-core", file), path.join(coreTarget, file));
  }

  const trainedData = path.join(target, "eng.traineddata.gz");
  if (!(await exists(trainedData))) {
    const response = await fetch("https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz");
    if (!response.ok) throw new Error(`Could not download language data: HTTP ${response.status}`);
    await writeFile(trainedData, Buffer.from(await response.arrayBuffer()));
  }

  console.log("Handwriting OCR assets are ready in public/tesseract.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
