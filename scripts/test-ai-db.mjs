// Database tests run against PGlite in a temporary directory, so they exercise the
// real SQL, the real adapters and the real import path without needing a server.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createAdapter,
  ensureSchema,
  importJsonStore,
  loadDocument,
  saveDocument,
} from "../server/ai/db.js";

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
    failures.push(name);
  }
};

const dir = mkdtempSync(path.join(os.tmpdir(), "rakini-ai-db-"));
const adapter = await createAdapter({ mode: "pglite", env: { PGLITE_DIR: path.join(dir, "pg") } });

console.log("== schema ==");
await ensureSchema(adapter);
await ensureSchema(adapter);
const tables = await adapter.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
const names = tables.rows.map((row) => row.table_name);
check("schema creates every AI table", ["ai_documents", "ai_conversations", "ai_profiles", "ai_progress", "ai_quizzes", "ai_teacher_items", "ai_audit"].every((table) => names.includes(table)), names.join(","));
check("migration is recorded once", (await adapter.query("SELECT count(*)::int AS count FROM ai_schema_migrations")).rows[0].count === 1);

console.log("\n== round trip ==");
const document = {
  conversations: [{ id: "c1", collegeId: "col", userId: "u1", title: "Optics", messages: [{ role: "user", content: "hi" }], createdAt: "2026-01-01T00:00:00.000Z" }],
  documents: [{ id: "d1", collegeId: "col", userId: "u1", title: "Notes", kind: "text", pages: 1, chunks: [{ text: "Voltage is current times resistance.", vector: [0.1, 0.2] }], createdAt: "2026-01-01T00:00:00.000Z" }],
  profiles: { "col:u1": { level: "school", language: "en", goals: "pass physics" } },
  progress: [{ collegeId: "col", userId: "u1", subject: "physics", topic: "optics", correct: 2, total: 3, at: "2026-01-02T00:00:00.000Z" }],
  quizzes: [{ id: "q1", collegeId: "col", userId: "u1", items: [{ prompt: "?" }], createdAt: "2026-01-02T00:00:00.000Z" }],
  audit: [{ id: "a1", collegeId: "col", userId: "u1", action: "test", detail: "x", at: "2026-01-03T00:00:00.000Z" }],
  teacher: { plans: [{ id: "p1", collegeId: "col", userId: "t1", title: "Plan" }], papers: [], assignments: [], evaluations: [] },
};
const hashes = await saveDocument(adapter, document, {});
const loaded = await loadDocument(adapter);
check("documents survive the round trip", loaded.documents.length === 1 && loaded.documents[0].chunks[0].vector[1] === 0.2);
check("conversations survive the round trip", loaded.conversations[0].messages[0].content === "hi");
check("profiles are keyed by college and user", loaded.profiles["col:u1"].goals === "pass physics");
check("progress keeps its ordering and fields", loaded.progress[0].topic === "optics" && loaded.progress[0].total === 3);
check("teacher items are split back into buckets", loaded.teacher.plans.length === 1 && loaded.teacher.papers.length === 0);
check("audit survives the round trip", loaded.audit[0].action === "test");

console.log("\n== change detection ==");
const unchanged = await saveDocument(adapter, document, hashes);
check("unchanged document produces identical hashes", JSON.stringify(unchanged) === JSON.stringify(hashes));
const before = (await adapter.query("SELECT count(*)::int AS count FROM ai_progress")).rows[0].count;
const edited = structuredClone(document);
edited.progress = [];
await saveDocument(adapter, edited, hashes);
const after = (await adapter.query("SELECT count(*)::int AS count FROM ai_progress")).rows[0].count;
check("removed rows are deleted", before === 1 && after === 0, `${before} -> ${after}`);

console.log("\n== JSON import ==");
const storePath = path.join(dir, "store.json");
writeFileSync(storePath, JSON.stringify({
  documents: [{ id: "d2", collegeId: "col", userId: "u2", title: "Imported", kind: "text", pages: 1, chunks: [], createdAt: "2026-02-01T00:00:00.000Z" }],
  conversations: [],
  profiles: { "col:u2": { level: "senior-school" } },
  progress: [{ collegeId: "col", userId: "u2", subject: "math", topic: "algebra", correct: 1, total: 1, at: "2026-02-01T00:00:00.000Z" }],
  quizzes: [],
  audit: [],
  teacher: { plans: [], papers: [], assignments: [], evaluations: [] },
}), "utf8");
const imported = await importJsonStore(adapter, storePath);
check("import reports the row counts", imported.imported.documents === 1 && imported.imported.progress === 1 && imported.imported.profiles === 1, JSON.stringify(imported.imported));
const afterImport = await loadDocument(adapter);
check("imported data is readable", afterImport.documents.some((entry) => entry.id === "d2") && afterImport.profiles["col:u2"].level === "senior-school");

await adapter.close();
rmSync(dir, { recursive: true, force: true });
console.log("\n== summary ==");
if (failures.length) {
  console.log(`FAIL ${failures.length} check(s): ${failures.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log("ok   AI database suite passed");
}
