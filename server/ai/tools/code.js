// Code verification reuses the platform's existing sandbox runner, so an answer can
// quote real output instead of predicting it. Comparison is deliberately forgiving
// about trailing whitespace and line endings, and strict about everything else.
import { runCode } from "../../codeRunner.js";

const MAX_CODE_CHARS = 6000;
const MAX_STDIN_CHARS = 2000;
const DEFAULT_TOLERANCE = 1e-6;
const MATCH_MODES = new Set(["exact", "numeric", "contains"]);
const LANGUAGE_ALIASES = {
  py: "python",
  python3: "python",
  js: "javascript",
  node: "javascript",
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  java: "java",
};

export function normalizeOutput(text) {
  return String(text ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n+$/, "")
    .trim();
}

function numbersOf(text) {
  return (String(text ?? "").match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) || []).map(Number);
}

// Floating point output ("0.30000000000000004") should still match "0.3", so the
// numeric mode compares the numbers in order with a relative tolerance.
function numericMatch(actual, expected, tolerance = DEFAULT_TOLERANCE) {
  const left = numbersOf(actual);
  const right = numbersOf(expected);
  if (left.length === 0 || right.length === 0 || left.length !== right.length) return false;
  return left.every((value, index) => Math.abs(value - right[index]) <= tolerance * Math.max(1, Math.abs(right[index])));
}

function matchesOutput(actual, expected, matchMode, tolerance) {
  if (matchMode === "numeric") return numericMatch(actual, expected, tolerance);
  if (matchMode === "contains") return normalizeOutput(actual).includes(normalizeOutput(expected));
  return normalizeOutput(actual) === normalizeOutput(expected);
}

export async function verifyCode({
  language,
  code,
  stdin = "",
  expectedOutput,
  expectedExitCode = 0,
  matchMode = "exact",
  tolerance = DEFAULT_TOLERANCE,
} = {}) {
  const normalizedLanguage = LANGUAGE_ALIASES[String(language || "").toLowerCase()] || String(language || "").toLowerCase();
  if (!normalizedLanguage) return { ok: false, reason: "invalid_language", detail: "Name the language of the snippet." };
  if (typeof code !== "string" || !code.trim()) return { ok: false, reason: "empty_code", detail: "There is no code to run." };
  if (code.length > MAX_CODE_CHARS) return { ok: false, reason: "code_too_long", detail: `Snippets are limited to ${MAX_CODE_CHARS} characters.` };
  if (String(stdin).length > MAX_STDIN_CHARS) return { ok: false, reason: "stdin_too_long", detail: `Input is limited to ${MAX_STDIN_CHARS} characters.` };
  const mode = MATCH_MODES.has(String(matchMode)) ? String(matchMode) : "exact";

  let result;
  try {
    result = await runCode({ language: normalizedLanguage, code, stdin });
  } catch (error) {
    return { ok: false, reason: "runner_error", detail: error.message || "The sandbox could not run the code." };
  }

  const exitCode = typeof result.exitCode === "number" ? result.exitCode : result.code ?? null;
  const stdout = String(result.stdout ?? "");
  const stderr = String(result.stderr ?? "");
  if (result.timedOut) {
    return {
      ok: false,
      reason: "timeout",
      language: normalizedLanguage,
      exitCode,
      stdout: stdout.slice(0, 4000),
      stderr: stderr.slice(0, 2000),
      detail: "The snippet ran past the sandbox time limit and was stopped.",
    };
  }

  if (expectedOutput === undefined || expectedOutput === null) {
    return {
      ok: true,
      matched: null,
      language: normalizedLanguage,
      exitCode,
      stdout: stdout.slice(0, 4000),
      stderr: stderr.slice(0, 2000),
      detail: `The sandbox ran the snippet and exited with status ${exitCode}.`,
    };
  }

  const accepted = Array.isArray(expectedOutput) ? expectedOutput : [expectedOutput];
  const matched = accepted.some((candidate) => matchesOutput(stdout, candidate, mode, tolerance));
  const exitMatches = exitCode === Number(expectedExitCode);
  const expected = accepted.map((candidate) => normalizeOutput(candidate));
  return {
    ok: true,
    matched: matched && exitMatches,
    matchMode: mode,
    language: normalizedLanguage,
    exitCode,
    stdout: stdout.slice(0, 4000),
    stderr: stderr.slice(0, 2000),
    expected,
    detail: matched && exitMatches
      ? mode === "exact"
        ? "The snippet produced the expected output."
        : `The snippet produced the expected output (${mode} match).`
      : matched
        ? `Output matched but the exit status was ${exitCode}, not ${expectedExitCode}.`
        : `The snippet did not produce the expected output${mode === "exact" ? "" : ` (${mode} match)`}.`,
  };
}
