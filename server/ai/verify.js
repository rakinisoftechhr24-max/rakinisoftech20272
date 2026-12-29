// Independent checks run on every answer before it is returned. Nothing here
// rewrites the answer; the caller decides what to do with a failed check.
const CITATION_PATTERN = /\[source:\s*([^,\]]+)(?:,\s*page\s*([^\]]+))?\]/gi;

// One place decides what "pass", "warn" and "fail" mean per tool, so the answer
// panel and the /verify endpoint cannot drift apart. `strict` marks a claim the
// caller asked to be verified (a student's own equation or expected output), where
// a mismatch is a failure rather than something to note.
export function verificationOf(kind, result, { strict = true } = {}) {
  if (!result) return null;
  if (!result.ok) {
    return { status: "warn", detail: `The ${kind} check did not run: ${result.detail || result.reason || "unknown reason"}.` };
  }
  if (kind === "advanced") {
    const verified = result.verified === true;
    return {
      status: verified ? "pass" : "warn",
      detail: result.detail || (verified ? "The result was cross-checked." : "The result could not be cross-checked."),
    };
  }
  if (kind === "units") {
    return { status: result.consistent ? "pass" : strict ? "fail" : "warn", detail: result.detail };
  }
  if (kind === "code") {
    return result.matched === false ? { status: "fail", detail: result.detail } : { status: "pass", detail: result.detail };
  }
  return { status: "pass", detail: result.detail || `The ${kind} engine returned ${result.result}.` };
}

export function verifyResponse({ answer, plan }) {
  const checks = [];
  const sources = plan.sources || [];
  const knowledge = plan.knowledge;

  if (plan.mathResult) {
    checks.push({
      id: "mathematics",
      status: plan.mathResult.ok ? "pass" : "warn",
      detail: plan.mathResult.ok
        ? `Symbolic engine returned ${plan.mathResult.result}${plan.mathResult.steps?.length ? ` (${plan.mathResult.steps.join("; ")})` : ""}.`
        : `Symbolic check did not run: ${plan.mathResult.detail || plan.mathResult.reason}.`,
    });
  }

  const unitCheck = verificationOf("units", plan.unitCheck, { strict: false });
  if (unitCheck) checks.push({ id: "units", ...unitCheck });

  const codeCheck = verificationOf("code", plan.codeCheck);
  if (codeCheck) {
    checks.push({
      id: "code",
      ...codeCheck,
      detail: plan.codeCheck.ok && plan.codeCheck.matched !== false
        ? `Sandbox ran ${plan.codeCheck.language} and exited with status ${plan.codeCheck.exitCode}.`
        : codeCheck.detail,
    });
  }

  const advancedCheck = verificationOf("advanced", plan.advancedCheck);
  if (advancedCheck) checks.push({ id: "advanced", ...advancedCheck });

  const cited = [...String(answer).matchAll(CITATION_PATTERN)].map((match) => ({
    title: match[1].trim(),
    page: match[2] ? match[2].trim() : null,
  }));
  if (cited.length > 0) {
    const known = new Set([
      ...sources.map((source) => source.title),
      ...(knowledge?.sources || []).map((source) => source.title),
    ]);
    const unresolved = cited.filter((citation) => !known.has(citation.title));
    checks.push({
      id: "citations",
      status: unresolved.length === 0 ? "pass" : "fail",
      detail: unresolved.length === 0
        ? `${cited.length} citation(s) resolve to supplied sources.`
        : `Unresolved citation(s): ${unresolved.map((citation) => citation.title).join(", ")}.`,
    });
  }

  checks.push({
    id: "grounding",
    status: knowledge || sources.length > 0 ? "pass" : "warn",
    detail: knowledge
      ? `Answer built from the verified entry "${knowledge.title}".`
      : sources.length > 0
        ? `Answer uses ${sources.length} retrieved passage(s) from the student's documents.`
        : "No verified entry or retrieved passage was available for this question.",
  });

  const failed = checks.filter((check) => check.status === "fail");
  const warnings = checks.filter((check) => check.status === "warn");
  const confidence = Math.max(0.15, Math.min(0.95,
    (plan.confidence ?? 0.3)
    + (knowledge ? 0.12 : 0)
    + (sources.length > 0 ? 0.08 : 0)
    + (plan.mathResult?.ok ? 0.12 : 0)
    + (plan.unitCheck?.ok && plan.unitCheck.consistent ? 0.06 : 0)
    + (plan.codeCheck?.ok ? 0.08 : 0)
    + (plan.advancedCheck?.verified ? 0.1 : 0)
    - (failed.length * 0.25)
    - (warnings.length * 0.05)));

  return {
    checks,
    confidence: Number(confidence.toFixed(2)),
    verified: failed.length === 0
      && (Boolean(knowledge) || sources.length > 0 || Boolean(plan.mathResult?.ok)
        || Boolean(plan.codeCheck?.ok) || Boolean(plan.advancedCheck?.verified)),
  };
}
