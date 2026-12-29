import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const STORE_DIR = path.join(process.cwd(), "server", "data", "ai");
const EMPTY = { conversations: [], documents: [], profiles: {}, progress: [], quizzes: [] };

let cache = null;
let writeQueue = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    const raw = await readFile(path.join(STORE_DIR, "store.json"), "utf8");
    const parsed = JSON.parse(raw);
    cache = { ...structuredClone(EMPTY), ...parsed };
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache;
}

function persist(data) {
  const snapshot = JSON.stringify(data, null, 2);
  writeQueue = writeQueue.then(async () => {
    await mkdir(STORE_DIR, { recursive: true });
    const temporary = path.join(STORE_DIR, `store.${process.pid}.tmp`);
    await writeFile(temporary, snapshot, "utf8");
    await rename(temporary, path.join(STORE_DIR, "store.json"));
  });
  return writeQueue;
}

export async function mutate(fn) {
  const data = await load();
  const result = await fn(data);
  await persist(data);
  return result;
}

export async function read(fn) {
  return fn(await load());
}

export function resetForTests() {
  cache = null;
}
