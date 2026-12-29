// Database layer for the AI store. Two adapters share one interface: node-postgres
// for a real server and PGlite for tests and local runs without a database server.
// Rows keep the full record in `data`, so loading returns exactly what was saved.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(HERE, "..", "..", "db", "schema.sql");
const MIGRATION_ID = "001_initial";

export const COLLECTIONS = ["documents", "conversations", "progress", "quizzes", "audit"];

export function dbMode(env = process.env) {
  const explicit = String(env.AI_STORE || "").toLowerCase();
  if (explicit === "postgres" || explicit === "pglite") return explicit;
  if (explicit === "json") return "json";
  if (env.DATABASE_URL) return "postgres";
  if (env.PGLITE_DIR) return "pglite";
  return "json";
}

export async function createAdapter({ mode = dbMode(), env = process.env } = {}) {
  if (mode === "postgres") {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      max: Number(env.DATABASE_POOL_SIZE) || 5,
    });
    return {
      mode,
      query: (text, params) => pool.query(text, params),
      exec: (text) => pool.query(text),
      close: () => pool.end(),
    };
  }
  if (mode === "pglite") {
    const { PGlite } = await import("@electric-sql/pglite");
    const client = new PGlite(env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite"));
    return {
      mode,
      query: (text, params) => client.query(text, params),
      exec: (text) => client.exec(text),
      close: () => client.close(),
    };
  }
  throw new Error(`No database adapter for mode "${mode}". Use postgres or pglite.`);
}

export async function ensureSchema(adapter) {
  const schema = await readFile(SCHEMA_PATH, "utf8");
  await adapter.exec(schema);
  await adapter.query(
    "INSERT INTO ai_schema_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING",
    [MIGRATION_ID],
  );
  return { migration: MIGRATION_ID };
}

function rowId(prefix, entry, index) {
  return entry.id || `${prefix}-${createHash("sha1").update(`${entry.collegeId}|${entry.userId}|${entry.at || entry.createdAt || index}|${index}`).digest("hex").slice(0, 16)}`;
}

function timestamp(value) {
  const time = value ? new Date(value) : new Date();
  return Number.isNaN(time.getTime()) ? new Date() : time;
}

function emptyDocument() {
  return { conversations: [], documents: [], profiles: {}, progress: [], quizzes: [], audit: [], teacher: { plans: [], papers: [], assignments: [], evaluations: [] } };
}

// Loading rebuilds the same document shape the JSON store uses, so every existing
// caller keeps working unchanged.
export async function loadDocument(adapter) {
  const document = emptyDocument();
  const [documents, conversations, profiles, progress, quizzes, audit, teacher] = await Promise.all([
    adapter.query("SELECT data FROM ai_documents"),
    adapter.query("SELECT data FROM ai_conversations"),
    adapter.query("SELECT college_id, user_id, data FROM ai_profiles"),
    adapter.query("SELECT data FROM ai_progress ORDER BY at ASC"),
    adapter.query("SELECT data FROM ai_quizzes"),
    adapter.query("SELECT data FROM ai_audit ORDER BY at DESC"),
    adapter.query("SELECT kind, data FROM ai_teacher_items"),
  ]);

  document.documents = documents.rows.map((row) => row.data);
  document.conversations = conversations.rows.map((row) => row.data);
  for (const row of profiles.rows) document.profiles[`${row.college_id}:${row.user_id}`] = row.data;
  document.progress = progress.rows.map((row) => row.data);
  document.quizzes = quizzes.rows.map((row) => row.data);
  document.audit = audit.rows.map((row) => row.data);
  for (const row of teacher.rows) {
    const bucket = { plan: "plans", paper: "papers", assignment: "assignments", evaluation: "evaluations" }[row.kind];
    if (bucket) document.teacher[bucket].push(row.data);
  }
  return document;
}

function hashOf(value) {
  return createHash("sha1").update(JSON.stringify(value)).digest("hex");
}

async function replaceCollection(adapter, table, rows, insertSql, idColumn = "id") {
  const ids = [];
  for (const row of rows) {
    await adapter.query(insertSql, row.params);
    ids.push(row.id);
  }
  if (ids.length === 0) {
    await adapter.query(`DELETE FROM ${table}`);
    return;
  }
  await adapter.query(`DELETE FROM ${table} WHERE NOT (${idColumn} = ANY($1::text[]))`, [ids]);
}

// Only collections whose contents changed are written, so a chat turn does not
// rewrite every document in the college.
export function hashDocument(document) {
  const hashes = {};
  for (const collection of COLLECTIONS) hashes[collection] = hashOf(document[collection] || []);
  hashes.profiles = hashOf(document.profiles || {});
  hashes.teacher = hashOf(document.teacher || {});
  return hashes;
}

export async function saveDocument(adapter, document, previousHashes = {}) {
  const hashes = {};
  const changed = [];
  for (const collection of COLLECTIONS) {
    hashes[collection] = hashOf(document[collection] || []);
    if (hashes[collection] !== previousHashes[collection]) changed.push(collection);
  }
  hashes.profiles = hashOf(document.profiles || {});
  hashes.teacher = hashOf(document.teacher || {});
  if (hashes.profiles !== previousHashes.profiles) changed.push("profiles");
  if (hashes.teacher !== previousHashes.teacher) changed.push("teacher");

  for (const collection of changed) {
    if (collection === "documents") {
      await replaceCollection(adapter, "ai_documents", (document.documents || []).map((entry, index) => ({
        id: rowId("doc", entry, index),
        params: [rowId("doc", entry, index), entry.collegeId || "unknown", entry.userId || "unknown", entry.kind || null, timestamp(entry.createdAt), JSON.stringify(entry)],
      })), "INSERT INTO ai_documents (id, college_id, user_id, kind, created_at, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, kind = EXCLUDED.kind");
    }
    if (collection === "conversations") {
      await replaceCollection(adapter, "ai_conversations", (document.conversations || []).map((entry, index) => ({
        id: rowId("conv", entry, index),
        params: [rowId("conv", entry, index), entry.collegeId || "unknown", entry.userId || "unknown", timestamp(entry.updatedAt || entry.createdAt), entry.responseLanguage || null, JSON.stringify(entry)],
      })), "INSERT INTO ai_conversations (id, college_id, user_id, updated_at, response_language, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at, response_language = EXCLUDED.response_language");
    }
    if (collection === "progress") {
      await replaceCollection(adapter, "ai_progress", (document.progress || []).map((entry, index) => {
        const id = rowId("progress", entry, index);
        return {
          id,
          params: [id, entry.collegeId || "unknown", entry.userId || "unknown", entry.subject || null, entry.topic || null, Number(entry.correct) || 0, Number(entry.total) || 1, timestamp(entry.at), JSON.stringify(entry)],
        };
      }), "INSERT INTO ai_progress (id, college_id, user_id, subject, topic, correct, total, at, data) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data");
    }
    if (collection === "quizzes") {
      await replaceCollection(adapter, "ai_quizzes", (document.quizzes || []).map((entry, index) => ({
        id: rowId("quiz", entry, index),
        params: [rowId("quiz", entry, index), entry.collegeId || "unknown", entry.userId || "unknown", timestamp(entry.createdAt), entry.language || null, JSON.stringify(entry)],
      })), "INSERT INTO ai_quizzes (id, college_id, user_id, created_at, language, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, language = EXCLUDED.language");
    }
    if (collection === "audit") {
      await replaceCollection(adapter, "ai_audit", (document.audit || []).map((entry, index) => ({
        id: rowId("audit", entry, index),
        params: [rowId("audit", entry, index), entry.collegeId || "unknown", entry.userId || null, entry.action || "unknown", timestamp(entry.at), JSON.stringify(entry)],
      })), "INSERT INTO ai_audit (id, college_id, user_id, action, at, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data");
    }
    if (collection === "profiles") {
      const rows = Object.entries(document.profiles || {}).map(([key, profile]) => {
        const [collegeId, ...rest] = key.split(":");
        return { key, collegeId, userId: rest.join(":"), profile };
      });
      for (const row of rows) {
        const preferences = row.profile.languagePreferences ? JSON.stringify(row.profile.languagePreferences) : null;
        await adapter.query(
          "INSERT INTO ai_profiles (college_id, user_id, updated_at, preferred_language, voice_language, language_proficiency, language_learning_preferences, data) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb) ON CONFLICT (college_id, user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at, preferred_language = EXCLUDED.preferred_language, voice_language = EXCLUDED.voice_language, language_proficiency = EXCLUDED.language_proficiency, language_learning_preferences = EXCLUDED.language_learning_preferences",
          [
            row.collegeId,
            row.userId,
            timestamp(row.profile.updatedAt || row.profile.createdAt),
            row.profile.preferredLanguage || "en",
            row.profile.voiceLanguage || row.profile.preferredLanguage || "en",
            row.profile.languageProficiency || null,
            preferences,
            JSON.stringify(row.profile),
          ],
        );
      }
      const keep = rows.map((row) => `${row.collegeId}:${row.userId}`);
      if (keep.length === 0) await adapter.query("DELETE FROM ai_profiles");
      else {
        const placeholders = keep.map((_, index) => `($${index * 2 + 1}, $${index * 2 + 2})`).join(", ");
        const params = rows.flatMap((row) => [row.collegeId, row.userId]);
        await adapter.query(`DELETE FROM ai_profiles WHERE (college_id, user_id) NOT IN (${placeholders})`, params);
      }
    }
    if (collection === "teacher") {
      const kinds = { plans: "plan", papers: "paper", assignments: "assignment", evaluations: "evaluation" };
      const rows = [];
      for (const [bucket, kind] of Object.entries(kinds)) {
        for (const [index, entry] of (document.teacher?.[bucket] || []).entries()) {
          const id = rowId(kind, entry, index);
          rows.push({
            id,
            params: [id, entry.collegeId || "unknown", entry.userId || "unknown", kind, timestamp(entry.createdAt), JSON.stringify(entry)],
          });
        }
      }
      await replaceCollection(adapter, "ai_teacher_items", rows, "INSERT INTO ai_teacher_items (id, college_id, user_id, kind, created_at, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data");
    }
  }
  return hashes;
}

// Used by the import script: reads the JSON store and writes it into the database.
export async function importJsonStore(adapter, storePath) {
  const raw = await readFile(storePath, "utf8");
  const parsed = JSON.parse(raw);
  const document = { ...emptyDocument(), ...parsed };
  const hashes = await saveDocument(adapter, document, {});
  return {
    imported: {
      documents: document.documents.length,
      conversations: document.conversations.length,
      profiles: Object.keys(document.profiles || {}).length,
      progress: document.progress.length,
      quizzes: document.quizzes.length,
      audit: (document.audit || []).length,
      teacher: Object.values(document.teacher || {}).reduce((sum, bucket) => sum + (bucket?.length || 0), 0),
    },
    hashes,
  };
}
