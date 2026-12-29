// Import an existing JSON store into Postgres (or PGlite). Safe to re-run: rows are
// upserted by id and rows missing from the JSON file are removed, so the database
// ends up an exact copy of the file.
import { existsSync } from "node:fs";
import path from "node:path";
import { createAdapter, dbMode, ensureSchema, importJsonStore } from "../server/ai/db.js";

const storePath = process.argv[2] || path.join(process.cwd(), "server", "data", "ai", "store.json");
const mode = dbMode();

if (mode === "json") {
  console.error("Set DATABASE_URL (Postgres) or PGLITE_DIR / AI_STORE=pglite before running this script.");
  process.exit(1);
}
if (!existsSync(storePath)) {
  console.error(`No JSON store at ${storePath}. Nothing to import.`);
  process.exit(1);
}

const adapter = await createAdapter({ mode });
try {
  await ensureSchema(adapter);
  const result = await importJsonStore(adapter, storePath);
  console.log(`Imported ${storePath} into ${mode}:`);
  for (const [name, count] of Object.entries(result.imported)) console.log(`  ${name}: ${count}`);
  console.log("Migration complete.");
} finally {
  await adapter.close();
}
