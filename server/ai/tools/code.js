// Code verification reuses the platform's existing sandbox runner, so an answer can
// quote real output instead of predicting it. Comparison is deliberately forgiving
// about trailing whitespace and line endings, and strict about everything else.
import { runCode } from "../../codeRunner.js";

const MAX_CODE_CHARS = 6000;
const MAX_STDIN_CHARS = 2000;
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
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n+$/, "")
    .trim();
}

export async function verifyCode({ language, code, stdin = "", expectedOutput, expectedExitCode = 0 }) {
  const normalizedLanguage = LANGUAGE_ALIASES[String(language || "").toLowerCase()] || String(language || "").toLowerCase();
  if (!normalizedLanguage) return { ok: false, reason: "invalid_language", detail: "Name the language of the snippet." };
  if (typeof code !== "string" || !code.trim()) return { ok: false, reason: "empty_code", detail: "There is no code to run." };
  if (code.length > MAX_CODE_CHARS) return { ok: false, reason: "code_too_long", detail: `Snippets are limited to ${MAX_CODE_CHARS} characters.` };
  if (String(stdin).length > MAX_STDIN_CHARS) return { ok: false, reason: "stdin_too_long", detail: `Input is limited to ${MAX_STDIN_CHARS} characters.` };

  let result;
  try {
    result = await runCode({ language: normalizedLanguage, code, stdin });
  } catch (error) {
    return { ok: false, reason: "runner_error", detail: error.message || "The sandbox could not run the code." };
  }

  const exitCode = typeof result.exitCode === "number" ? result.exitCode : result.code ?? null;
  const stdout = String(result.stdout ?? "");
  const stderr = String(result.stderr ?? "");

  if (expectedOutput === undefined) {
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

  const matched = normalizeOutput(stdout) === normalizeOutput(expectedOutput);
  const exitMatches = exitCode === Number(expectedExitCode);
  return {
    ok: true,
    matched: matched && exitMatches,
    language: normalizedLanguage,
    exitCode,
    stdout: stdout.slice(0, 4000),
    stderr: stderr.slice(0, 2000),
    expected: normalizeOutput(expectedOutput),
    detail: matched && exitMatches
      ? "The snippet produced the expected output."
      : matched
        ? `Output matched but the exit status was ${exitCode}, not ${expectedExitCode}.`
        : "The snippet did not produce the expected output.",
  };
}
