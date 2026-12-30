import { copyFile, mkdir, access, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const target = path.join(root, "public/tesseract");
const coreTarget = path.join(target, "core");

// tesseract.js picks a core variant at runtime (plain, SIMD or relaxed SIMD),
// so copy every LSTM build instead of a fixed list.
const CORE_PATTERN = /^tesseract-core-.*lstm\.wasm(\.js)?$/;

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
  const coreSource = path.join(root, "node_modules/tesseract.js-core");
  const coreFiles = (await readdir(coreSource)).filter((file) => CORE_PATTERN.test(file));
  if (!coreFiles.length) throw new Error("tesseract.js-core does not ship any LSTM builds.");
  for (const file of coreFiles) {
    await copyFile(path.join(coreSource, file), path.join(coreTarget, file));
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
