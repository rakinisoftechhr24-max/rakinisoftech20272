// Runs every regression suite against a freshly started API with empty stores.
// The suites assume first-run data and the API caches its file store in memory,
// so each one gets its own API process instead of relying on a manual reset.
// Requires the Vite dev server on :12000 (npm run dev:web) and Chromium.
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = process.env.WEB_ORIGIN || "http://localhost:12000";
const API_PORT = Number(process.env.API_PORT || 8787);
const SUITES = ["test:results", "test:exams", "test:ai", "test:levels", "test:erp", "test:e2e"];

const portFree = () => new Promise((resolve) => {
  const probe = net.createServer();
  probe.once("error", () => resolve(false));
  probe.once("listening", () => probe.close(() => resolve(true)));
  probe.listen(API_PORT, "127.0.0.1");
});

async function reachable(url) {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForApi(child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`API exited with code ${child.exitCode}`);
    if (await reachable(`http://localhost:${API_PORT}/api/health`)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("API did not answer on /api/health within 15s");
}

function stop(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", resolve);
    child.kill("SIGTERM");
    setTimeout(() => child.kill("SIGKILL"), 4000).unref();
  });
}

function runSuite(script) {
  return new Promise((resolve) => {
    const child = spawn("npm", ["run", script], { cwd: root, stdio: "inherit" });
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

async function main() {
  if (!(await reachable(WEB))) {
    throw new Error(`The web server is not answering at ${WEB}. Start it with npm run dev:web.`);
  }
  if (!(await portFree())) {
    throw new Error(`Port ${API_PORT} is already in use. Stop the API (npm run dev starts one) and run again.`);
  }

  const results = [];
  for (const suite of SUITES) {
    console.log(`\n=== ${suite} ===`);
    await rm(path.join(root, "server/data"), { recursive: true, force: true });
    const api = spawn(process.execPath, ["server/index.js"], { cwd: root, stdio: "ignore" });
    let code = 1;
    try {
      await waitForApi(api);
      code = await runSuite(suite);
    } catch (error) {
      console.error(error.message);
    } finally {
      await stop(api);
    }
    results.push({ suite, code });
  }

  const failed = results.filter((result) => result.code !== 0);
  console.log("\n=== summary ===");
  for (const result of results) console.log(`${result.code === 0 ? "ok  " : "FAIL"} ${result.suite}`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
