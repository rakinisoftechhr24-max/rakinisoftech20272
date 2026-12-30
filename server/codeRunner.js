import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";

const MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_SOURCE_BYTES = 200 * 1024;
const DEFAULT_TIMEOUT_MS = 15000;
const PRLIMIT = existsSync("/usr/bin/prlimit");

function kotlincPath() {
  if (process.env.KOTLINC_PATH) return process.env.KOTLINC_PATH;
  const candidates = [
    path.join(homedir(), ".local/kotlinc/bin/kotlinc"),
    "/opt/kotlin/kotlinc/bin/kotlinc",
  ];
  return candidates.find((candidate) => existsSync(candidate)) || "kotlinc";
}

function swiftcPath() {
  if (process.env.SWIFTC_PATH) return process.env.SWIFTC_PATH;
  const candidates = [
    path.join(homedir(), ".local/share/swiftly/bin/swiftc"),
    path.join(homedir(), ".local/swiftly/bin/swiftc"),
    "/usr/local/bin/swiftc",
    "/opt/swift/usr/bin/swiftc",
  ];
  return candidates.find((candidate) => existsSync(candidate)) || "swiftc";
}

function javaClassName(code) {
  const match = code.match(/\b(?:public\s+)?(?:final\s+|abstract\s+|sealed\s+)?(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/);
  return match ? match[1] : "Main";
}

function isEsm(code) {
  return /^\s*import\s[^;]*from\s/m.test(code) || /^\s*import\s*["'{]/m.test(code);
}

const LANGUAGES = [
  {
    id: "c", label: "C", monaco: "c", mode: "local", timeout: 15000,
    files: (code) => [["main.c", code]],
    build: [{ cmd: "gcc", args: ["main.c", "-std=c17", "-O1", "-pipe", "-Wall", "-o", "prog", "-lm"] }],
    run: { cmd: "./prog", args: [] },
  },
  {
    id: "cpp", label: "C++", monaco: "cpp", mode: "local", timeout: 15000,
    files: (code) => [["main.cpp", code]],
    build: [{ cmd: "g++", args: ["main.cpp", "-std=c++17", "-O1", "-pipe", "-Wall", "-o", "prog"] }],
    run: { cmd: "./prog", args: [] },
  },
  {
    id: "java", label: "Java", monaco: "java", mode: "local", timeout: 25000,
    files: (code) => [[`${javaClassName(code)}.java`, code]],
    build: (code) => [{ cmd: "javac", args: ["-encoding", "UTF-8", `${javaClassName(code)}.java`] }],
    run: (code) => ({ cmd: "java", args: ["-XX:+UseSerialGC", "-Xshare:auto", "-cp", ".", javaClassName(code)] }),
  },
  {
    id: "python", label: "Python", monaco: "python", mode: "local", timeout: 15000,
    files: (code) => [["main.py", code]],
    run: { cmd: "python3", args: ["-I", "-B", "main.py"], env: { PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1" } },
  },
  {
    id: "javascript", label: "JavaScript", monaco: "javascript", mode: "local", timeout: 15000,
    files: (code) => [[isEsm(code) ? "main.mjs" : "main.js", code]],
    run: (code) => ({ cmd: "node", args: [isEsm(code) ? "main.mjs" : "main.js"], env: { NODE_OPTIONS: "--max-old-space-size=256" } }),
  },
  {
    id: "typescript", label: "TypeScript", monaco: "typescript", mode: "local", timeout: 20000,
    transpile: true,
    files: (code) => [["main.ts", code]],
    run: { cmd: "node", args: ["main.mjs"], env: { NODE_OPTIONS: "--max-old-space-size=256" } },
  },
  {
    id: "kotlin", label: "Kotlin", monaco: "kotlin", mode: "local", timeout: 90000,
    files: (code) => [["main.kt", code]],
    build: [{ cmd: kotlincPath(), args: ["main.kt", "-include-runtime", "-d", "main.jar", "-nowarn"], timeout: 80000 }],
    run: { cmd: "java", args: ["-XX:+UseSerialGC", "-jar", "main.jar"] },
  },
  {
    id: "php", label: "PHP", monaco: "php", mode: "local", timeout: 15000,
    files: (code) => [["main.php", code]],
    run: { cmd: "php", args: ["-d", "display_errors=1", "-d", "error_reporting=E_ALL", "main.php"] },
  },
  {
    id: "csharp", label: "C#", monaco: "csharp", mode: "local", timeout: 25000,
    files: (code) => [["Main.cs", code]],
    build: [{ cmd: "mcs", args: ["-out:prog.exe", "Main.cs"] }],
    run: { cmd: "mono", args: ["prog.exe"] },
  },
  {
    id: "go", label: "Go", monaco: "go", mode: "local", timeout: 40000,
    files: (code) => [["main.go", code]],
    build: [{ cmd: "go", args: ["build", "-o", "/workspace/main", "main.go"], timeout: 40000 }],
    run: { cmd: "/workspace/main", args: [] },
    env: {
      GOCACHE: "/workspace/.gocache",
      GOPATH: "/workspace/.gopath",
      HOME: "/tmp",
      GO111MODULE: "off",
      GOFLAGS: "",
      CGO_ENABLED: "0",
    },
  },
  {
    id: "ruby", label: "Ruby", monaco: "ruby", mode: "local", timeout: 15000,
    files: (code) => [["main.rb", code]],
    run: { cmd: "ruby", args: ["main.rb"] },
  },
  {
    id: "bash", label: "Bash", monaco: "shell", mode: "local", timeout: 10000,
    files: (code) => [["main.sh", code]],
    run: { cmd: "bash", args: ["main.sh"] },
  },
  {
    id: "sql", label: "SQL (SQLite)", monaco: "sql", mode: "local", timeout: 10000,
    files: (code) => [["main.sql", code]],
    run: { cmd: "sqlite3", args: ["-header", "-column", "-bail", ":memory:", ".read main.sql"] },
  },
  {
    id: "rust", label: "Rust", monaco: "rust", mode: "local", timeout: 30000,
    files: (code) => [["main.rs", code]],
    build: [{ cmd: "rustc", args: ["-O", "main.rs", "-o", "prog"] }],
    run: { cmd: "./prog", args: [] },
  },
  {
    id: "lua", label: "Lua", monaco: "lua", mode: "local", timeout: 10000,
    files: (code) => [["main.lua", code]],
    run: { cmd: "lua5.4", args: ["main.lua"] },
  },
  {
    id: "perl", label: "Perl", monaco: "perl", mode: "local", timeout: 10000,
    files: (code) => [["main.pl", code]],
    run: { cmd: "perl", args: ["main.pl"] },
  },
  {
    id: "swift", label: "Swift", monaco: "swift", mode: "local", timeout: 20000,
    files: (code) => [["main.swift", code]],
    build: [{ cmd: swiftcPath(), args: ["-O", "main.swift", "-o", "prog"], timeout: 60000 }],
    run: { cmd: "./prog", args: [] },
  },
  {
    id: "dart", label: "Dart", monaco: "dart", mode: "local", timeout: 30000,
    files: (code) => [["main.dart", code]],
    run: { cmd: "dart", args: ["main.dart"] },
    env: (dir) => ({ PUB_CACHE: path.join(dir, ".pub-cache"), HOME: dir }),
  },
  {
    id: "r", label: "R", monaco: "r", mode: "local", timeout: 15000,
    files: (code) => [["main.R", code]],
    run: { cmd: "Rscript", args: ["--vanilla", "main.R"] },
    env: { R_HISTFILE: "/dev/null", R_ENVIRON_USER: "/dev/null" },
  },
  {
    "id": "latex",
    "label": "LaTeX",
    "monaco": "latex",
    "mode": "local",
    "timeout": 45000,
    "run": {
      "cmd": "pdflatex",
      "args": [
        "-interaction=nonstopmode",
        "-halt-on-error",
        "-file-line-error",
        "-no-shell-escape",
        "main.tex"
      ]
    }
  },
  {
    id: "latex",
    label: "LaTeX",
    monaco: "latex",
    mode: "local",
    timeout: 45000,
    files: (code) => [["main.tex", code]],
    run: {
      cmd: "pdflatex",
      args: [
        "-interaction=nonstopmode",
        "-halt-on-error",
        "-file-line-error",
        "-no-shell-escape",
        "main.tex"
      ]
    }
  },
];

const byId = new Map(LANGUAGES.map((language) => [language.id, language]));

function binaryFor(language) {
  if (language.mode !== "local") return null;
  const step = (typeof language.build === "function" ? language.build("")[0] : language.build?.[0]) || language.run;
  const cmd = typeof step === "function" ? step("").cmd : step.cmd;
  const resolved = typeof cmd === "function" ? cmd() : cmd;
  return resolved === "./prog" ? "gcc" : resolved;
}

const SANDBOX_IMAGE = process.env.CODELAB_SANDBOX_IMAGE || "rakini-codelab-sandbox:local";
const SUPPORTED_BINARIES = new Set(["gcc", "g++", "javac", "python3", "node", "kotlinc", "php", "mcs", "mono", "go", "ruby", "bash", "sqlite3", "rustc", "lua", "lua5.4", "perl", "swift", "swiftc", "dart", "Rscript", "scilab-cli", "pdflatex", "sage", "julia", "lean"]);
const availabilityCache = new Map();

function hasBinary(bin) {
  if (!bin || !SUPPORTED_BINARIES.has(bin)) return false;
  if (availabilityCache.has(bin)) return availabilityCache.get(bin);

  const result = spawnSync("docker", ["image", "inspect", SANDBOX_IMAGE], {
    timeout: 10000,
    windowsHide: true,
    stdio: "ignore",
  });
  const available = result.status === 0;
  availabilityCache.set(bin, available);
  return available;
}

export function languageCatalog() {
  return LANGUAGES.map((language) => ({
    id: language.id,
    label: language.label,
    monaco: language.monaco,
    mode: language.mode,
    available: hasBinary(binaryFor(language)),
  }));
}

function clip(value) {
  if (!value) return "";
  if (Buffer.byteLength(value) <= MAX_OUTPUT_BYTES) return value;
  return `${value.slice(0, MAX_OUTPUT_BYTES)}\nÃ¢â‚¬Â¦ output truncated at ${MAX_OUTPUT_BYTES / 1024} KB Ã¢â‚¬Â¦`;
}

function runStep({ cmd, args = [], cwd, env, timeout, input }) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const containerName = "rakini-code-" + process.pid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    const workspace = path.resolve(cwd);

    const dockerArgs = [
      "run", "-i", "--rm",
      "--name", containerName,
      "--network", "none",
      "--read-only",
      "--tmpfs", "/tmp:rw,nosuid,nodev,exec,size=64m",
      "--memory=512m",
      "--cpus=1",
      "--pids-limit=64",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
      "--user=1000:1000",
      "--mount", "type=bind,source=" + workspace + ",target=/workspace",
      "--workdir", "/workspace",
    ];

    for (const [key, value] of Object.entries(env || {})) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && value !== undefined && value !== null) {
        dockerArgs.push("--env", key + "=" + String(value));
      }
    }

    dockerArgs.push("--entrypoint", cmd, SANDBOX_IMAGE, ...args);

    let child;
    try {
      child = spawn("docker", dockerArgs, {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({
        exitCode: null, stdout: "", stderr: String(error?.message || error),
        timedOut: false, durationMs: 0, spawnError: true,
      });
      return;
    }

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const killContainer = () => {
      try {
        spawnSync("docker", ["kill", containerName], {
          timeout: 5000, windowsHide: true, stdio: "ignore",
        });
      } catch { /* container may already have exited */ }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killContainer();
      try { child.kill(); } catch { /* process may already have exited */ }
    }, timeout);

    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES * 2) stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES * 2) stderr += chunk.toString();
    });
    child.stdin.on("error", () => { /* program exited before reading stdin */ });

    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode, stdout, stderr, timedOut,
        durationMs: Date.now() - startedAt,
      });
    };

    child.on("error", (error) => {
      stderr += (stderr ? "\n" : "") + error.message;
      finish(null);
    });
    child.on("close", (code, signal) => {
      finish(signal ? 128 + (signal === "SIGKILL" ? 9 : 15) : code);
    });

    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

async function transpileTypeScript(code) {
  const { transform } = await import("esbuild");
  const result = await transform(code, { loader: "ts", format: "esm", target: "node20", sourcemap: false });
  return result.code;
}

function stripDir(text, dir) {
  if (!text) return "";
  return text.split(dir + path.sep).join("").split(dir).join("");
}

async function executeLocal(language, code, stdin) {
  const dir = await mkdtemp(path.join(tmpdir(), "rakini-code-"));
  const startedAt = Date.now();
  let files = language.files(code);
  let buildOutput = "";
  let buildFailed = false;
  let truncated = false;

  try {
    if (language.transpile) {
      try {
        files = [...files, ["main.mjs", await transpileTypeScript(code)]];
      } catch (error) {
        return {
          ok: false, stage: "build", exitCode: 1, stdout: "", stderr: "",
          buildOutput: `TypeScript transpile error: ${error.message}`, durationMs: Date.now() - startedAt,
          provider: "local", truncated: false, timedOut: false,
          diagnostics: parseDiagnostics(String(error.message), language),
        };
      }
    }
    for (const [name, content] of files) {
      await writeFile(path.join(dir, name), content, "utf8");
    }
    if (language.id === "latex") {
      const result = await runStep({ ...language.run, cwd: dir, env: {}, timeout: language.timeout });
      const compilerOutput = clip(stripDir([result.stdout, result.stderr].filter(Boolean).join("\n"), dir));
      if (result.exitCode !== 0 || result.timedOut) {
        return { ok: false, stage: "build", exitCode: result.exitCode, stdout: "", stderr: clip(result.stderr || ""),
          buildOutput: compilerOutput, durationMs: Date.now() - startedAt, provider: "local",
          truncated: false, timedOut: Boolean(result.timedOut), diagnostics: parseDiagnostics(compilerOutput, language) };
      }
      const pdf = await readFile(path.join(dir, "main.pdf"));
      if (pdf.length > 5 * 1024 * 1024) {
        return { ok: false, stage: "build", exitCode: 1, stdout: "", stderr: "",
          buildOutput: "Generated PDF exceeds the 5 MB preview limit.", durationMs: Date.now() - startedAt,
          provider: "local", truncated: false, timedOut: false, diagnostics: [] };
      }
      return { ok: true, stage: "run", exitCode: 0, stdout: "PDF generated successfully.", stderr: "",
        buildOutput: compilerOutput, durationMs: Date.now() - startedAt, provider: "local",
        truncated: false, timedOut: false, diagnostics: [], pdfBase64: pdf.toString("base64"), pdfFileName: "main.pdf" };
    }
    const baseEnv = typeof language.env === "function" ? language.env(dir) : language.env || {};

    const buildSteps = typeof language.build === "function" ? language.build(code) : language.build || [];
    for (const step of buildSteps) {
      const result = await runStep({ ...step, cwd: dir, env: baseEnv, timeout: step.timeout || language.timeout });
      buildOutput += [result.stdout, result.stderr].filter(Boolean).join("\n");
      if (result.timedOut) buildOutput += `\nBuild timed out after ${Math.round((step.timeout || language.timeout) / 1000)}s.`;
      if (result.exitCode !== 0 || result.timedOut) {
        buildFailed = true;
        truncated = truncated || result.stdout.length > MAX_OUTPUT_BYTES || result.stderr.length > MAX_OUTPUT_BYTES;
        break;
      }
    }

    if (buildFailed) {
      const cleanBuild = clip(stripDir(buildOutput, dir));
      return {
        ok: false, stage: "build", exitCode: 1, stdout: "", stderr: "",
        buildOutput: cleanBuild, durationMs: Date.now() - startedAt, provider: "local",
        truncated, timedOut: buildOutput.includes("timed out"), diagnostics: parseDiagnostics(cleanBuild, language),
      };
    }

    const runSpec = typeof language.run === "function" ? language.run(code) : language.run;
    const result = await runStep({
      ...runSpec, cwd: dir, env: { ...baseEnv, ...(runSpec.env || {}) },
      timeout: language.timeout, input: stdin,
    });

    const stdout = clip(stripDir(result.stdout, dir));
    const stderr = clip(stripDir(result.stderr, dir));
    const cleanBuild = clip(stripDir(buildOutput, dir));
    const timedOut = result.timedOut;
    const memoryLimitExceeded = result.exitCode === 137 && !timedOut;
    const memoryError = "Process terminated with SIGKILL (exit code 137). The container may have exceeded its memory limit.";
    const finalStderr = timedOut
      ? `${stderr}${stderr ? "\n" : ""}Execution timed out after ${Math.round(language.timeout / 1000)}s.`
      : memoryLimitExceeded
        ? `${stderr}${stderr ? "\n" : ""}${memoryError}`
        : stderr;
    const diagnostics = parseDiagnostics(`${cleanBuild}\n${finalStderr}`, language);
    if (memoryLimitExceeded) {
      diagnostics.push({ line: null, column: null, severity: 1, message: memoryError });
    }

    return {
      ok: result.exitCode === 0 && !timedOut && !memoryLimitExceeded,
      stage: "run",
      exitCode: result.exitCode,
      stdout,
      stderr: clip(finalStderr),
      buildOutput: cleanBuild,
      durationMs: Date.now() - startedAt,
      provider: "local",
      truncated,
      timedOut,
      diagnostics,
    };
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const SEVERITY_BY_WORD = { "fatal error": 1, error: 1, warning: 2, note: 3 };

function parseDiagnostics(text, language) {
  if (!text) return [];
  const diagnostics = [];
  const seen = new Set();
  const add = ({ line, column = 1, severity = 1, message }) => {
    const numericLine = Number(line);
    if (!Number.isFinite(numericLine) || numericLine <= 0 || !message) return;
    const key = `${numericLine}:${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    diagnostics.push({ line: numericLine, column: Number(column) || 1, severity, message: String(message).trim() });
  };
  const collect = (regex, mapper) => {
    for (const match of text.matchAll(regex)) add(mapper(match));
  };

  collect(/^\s*([\w./-]+\.cs)\((\d+),(\d+)\):\s*(error|warning)\s+(\w+):\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], severity: SEVERITY_BY_WORD[m[4]] || 1, message: `${m[5]}: ${m[6]}` }));
  collect(/^\s*([\w./-]+\.java):(\d+):\s*(error|warning):\s*(.*)$/gm,
    (m) => ({ line: m[2], severity: SEVERITY_BY_WORD[m[3]] || 1, message: m[4] }));
  collect(/^\s*([\w./-]+\.kt):(\d+):(\d+):\s*(error|warning):\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], severity: SEVERITY_BY_WORD[m[4]] || 1, message: m[5] }));
  collect(/^\s*(?:\.\/)?([\w./-]+\.(?:c|h|cpp|cc|hpp)):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], severity: SEVERITY_BY_WORD[m[4]] || 1, message: m[5] }));
  collect(/^\s*(?:\.\/)?([\w./-]+\.go):(\d+):(?:(\d+):)?\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], message: m[4] }));
  collect(/^\s*(?:\.\/)?([\w./-]+\.rs):(\d+):(\d+)/gm,
    (m) => ({ line: m[2], column: m[3], message: "Rust compiler error" }));
  collect(/^\s*([\w./-]+\.rb):(\d+):\s*(.*)$/gm,
    (m) => ({ line: m[2], message: m[3] }));
  collect(/^\s*([\w./-]+\.swift):(\d+):(\d+):\s*(error|warning|note):\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], severity: SEVERITY_BY_WORD[m[4]] || 1, message: m[5] }));
  collect(/^\s*([\w./-]+\.dart):(\d+):(\d+):\s*(Error|Warning):\s*(.*)$/gm,
    (m) => ({ line: m[2], column: m[3], severity: m[4] === "Warning" ? 2 : 1, message: m[5] }));
  collect(/in ([\w./-]+\.php) on line (\d+)/g,
    (m) => ({ line: m[2], message: text.split("\n").find((line) => line.includes(`on line ${m[2]}`))?.trim() || "PHP error" }));

  if (["javascript", "typescript"].includes(language?.id)) {
    const messageMatch = text.match(/^(\w*Error)(?::\s*(.*))?$/m);
    const location = [...text.matchAll(/main\.m?js:(\d+)(?::(\d+))?/g)].pop();
    if (messageMatch) {
      add({
        line: location ? location[1] : 1,
        column: location?.[2] || 1,
        message: `${messageMatch[1]}${messageMatch[2] ? `: ${messageMatch[2]}` : ""}`,
      });
    }
  }

  if (language?.id === "r") {
    const message = text.match(/^\s*Error[^\n]*/m);
    if (message) add({ line: 1, message: message[0].trim() });
  }

  if (language?.id === "python") {
    const lineMatch = [...text.matchAll(/File "main\.py", line (\d+)/g)].pop();
    const messageMatch = text.match(/^(\w*(?:Error|Exception|Interrupt)):\s*(.*)$/m);
    if (messageMatch) {
      add({
        line: lineMatch ? lineMatch[1] : 1,
        message: `${messageMatch[1]}: ${messageMatch[2]}`,
      });
    }
  }

  return diagnostics.sort((a, b) => a.line - b.line).slice(0, 40);
}

export async function runCode({ language: languageId, code, stdin = "" }) {
  const language = byId.get(languageId);
  if (!language) {
    const error = new Error(`Unsupported language: ${languageId}`);
    error.statusCode = 400;
    throw error;
  }
  if (typeof code !== "string" || !code.trim()) {
    const error = new Error("Code is required.");
    error.statusCode = 400;
    throw error;
  }
  if (Buffer.byteLength(code, "utf8") > MAX_SOURCE_BYTES) {
    const error = new Error(`Source is limited to ${MAX_SOURCE_BYTES / 1024} KB.`);
    error.statusCode = 413;
    throw error;
  }
  if (Buffer.byteLength(stdin, "utf8") > MAX_SOURCE_BYTES) {
    const error = new Error(`Standard input is limited to ${MAX_SOURCE_BYTES / 1024} KB.`);
    error.statusCode = 413;
    throw error;
  }
  if (!hasBinary(binaryFor(language))) {
    return {
      ok: false, stage: "build", exitCode: null, stdout: "", stderr: "",
      buildOutput: `${language.label} toolchain is not installed on this server.`,
      durationMs: 0, provider: "local", truncated: false, timedOut: false, diagnostics: [],
    };
  }
  const result = await executeLocal(language, code, stdin);
  return { ...result, language: language.id, label: language.label };
}

const DEBUG_WRAPPER = `
import builtins, json, sys, io

_source = __RAKINI_SOURCE__
_filename = "main.py"

def _emit(payload):
    print(json.dumps(payload))

try:
    _code = compile(_source, _filename, "exec")
except SyntaxError as exc:
    _emit({"steps": [], "status": "error", "output": "", "truncated": False,
           "error": {"type": type(exc).__name__, "message": str(exc), "line": exc.lineno}})
    raise SystemExit(0)

_builtin_input = builtins.input

def _rakini_input(prompt=""):
    raise EOFError("input() is not available while stepping through the debugger")

builtins.input = _rakini_input
_stdout = io.StringIO()
sys.stdout = _stdout
sys.stderr = _stdout

_steps = []
_limit = 400

def _safe(value):
    try:
        text = repr(value)
    except Exception:
        return "<unrepr>"
    return text if len(text) <= 160 else text[:157] + "..."

def _tracer(frame, event, arg):
    if frame.f_code.co_filename != _filename:
        return None
    if event == "line":
        if len(_steps) < _limit:
            _steps.append({
                "line": frame.f_lineno,
                "locals": {key: _safe(val) for key, val in list(frame.f_locals.items()) if not key.startswith("__")},
                "stdout": _stdout.getvalue(),
            })
        return _tracer
    return _tracer

_status = "completed"
_error = None
_namespace = {"__name__": "__main__", "__builtins__": builtins}
sys.settrace(_tracer)
try:
    exec(_code, _namespace)
except SystemExit:
    pass
except BaseException as exc:
    _status = "error"
    _error = {"type": type(exc).__name__, "message": str(exc), "line": getattr(exc, "lineno", None)}
finally:
    sys.settrace(None)
    sys.stdout = sys.__stdout__
    sys.stderr = sys.__stderr__

print(json.dumps({
    "steps": _steps,
    "status": _status,
    "error": _error,
    "output": _stdout.getvalue(),
    "truncated": len(_steps) >= _limit,
}))
`;

export async function debugPython(code) {
  if (typeof code !== "string" || !code.trim()) {
    const error = new Error("Code is required.");
    error.statusCode = 400;
    throw error;
  }
  const dir = await mkdtemp(path.join(tmpdir(), "rakini-debug-"));
  const script = DEBUG_WRAPPER.replace("__RAKINI_SOURCE__", JSON.stringify(code));
  try {
    await writeFile(path.join(dir, "debug_runner.py"), script, "utf8");
    const result = await runStep({
      cmd: "python3", args: ["-I", "-B", "debug_runner.py"], cwd: dir, timeout: 20000, env: { PYTHONIOENCODING: "utf-8" },
    });
    const payloadText = result.stdout.trim().split("\n").pop() || "";
    let payload;
    try {
      payload = JSON.parse(payloadText);
    } catch {
      return {
        ok: false,
        error: "Could not trace this program. It may use unsupported syntax or an infinite loop.",
        raw: clip(stripDir(result.stderr || result.stdout, dir)),
        steps: [],
      };
    }
    return {
      ok: payload.status !== "error",
      status: payload.status,
      steps: payload.steps,
      error: payload.error,
      output: clip(payload.output),
      truncated: payload.truncated,
    };
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

