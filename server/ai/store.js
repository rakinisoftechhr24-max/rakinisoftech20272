import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createAdapter, dbMode, ensureSchema, hashDocument, loadDocument, saveDocument } from "./db.js";

const STORE_DIR = process.env.AI_STORE_DIR || path.join(process.cwd(), "server", "data", "ai");
const MODE = dbMode();
const EMPTY = {
  conversations: [],
  documents: [],
  profiles: {},
  progress: [],
  quizzes: [],
  practice: [],
  uploads: [],
  audit: [],
  teacher: { plans: [], papers: [], assignments: [], evaluations: [] },
};

let cache = null;
let writeQueue = Promise.resolve();
let adapter = null;
let hashes = {};

async function database() {
  if (adapter) return adapter;
  adapter = await createAdapter({ mode: MODE });
  await ensureSchema(adapter);
  return adapter;
}

async function load() {
  if (cache) return cache;
  if (MODE !== "json") {
    const db = await database();
    cache = { ...structuredClone(EMPTY), ...(await loadDocument(db)) };
    hashes = hashDocument(cache);
    return cache;
  }
  try {
    const raw = await readFile(path.join(STORE_DIR, "store.json"), "utf8");
    const parsed = JSON.parse(raw);
    cache = { ...structuredClone(EMPTY), ...parsed };
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache;
}

async function persistToDatabase(snapshot) {
  const db = await database();
  hashes = await saveDocument(db, snapshot, hashes);
}

function persist(data) {
  if (MODE !== "json") {
    writeQueue = writeQueue.then(() => persistToDatabase(data));
    return writeQueue;
  }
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

export function storeBackend() {
  return MODE === "json" ? { mode: "json", path: path.join(STORE_DIR, "store.json") } : { mode: MODE };
}

export async function resetForTests() {
  cache = null;
  hashes = {};
  if (adapter?.close) await adapter.close();
  adapter = null;
}
