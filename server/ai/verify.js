// Independent checks run on every answer before it is returned. Nothing here
// rewrites the answer; the caller decides what to do with a failed check.
const CITATION_PATTERN = /\[source:\s*([^,\]]+)(?:,\s*page\s*([^\]]+))?\]/gi;

export function verifyResponse({ answer, plan }) {
  const checks = [];
  const sources = plan.sources || [];
  const knowledge = plan.knowledge;

  if (plan.mathResult) {
    const result = plan.mathResult;
    checks.push({
      id: "mathematics",
      status: result.ok ? "pass" : "warn",
      detail: result.ok
        ? `Symbolic engine returned ${result.result}${result.steps?.length ? ` (${result.steps.join("; ")})` : ""}.`
        : `Symbolic check did not run: ${result.detail || result.reason}.`,
    });
  }

  if (plan.unitCheck) {
    const unit = plan.unitCheck;
    checks.push({
      id: "units",
      status: unit.ok ? (unit.consistent ? "pass" : "warn") : "warn",
      detail: unit.ok ? unit.detail : `Unit check did not run: ${unit.reason}.`,
    });
  }

  if (plan.codeCheck) {
    const code = plan.codeCheck;
    checks.push({
      id: "code",
      status: code.ok ? "pass" : "warn",
      detail: code.ok
        ? `Sandbox ran ${code.language} and exited with status ${code.exitCode}.`
        : `The sandbox did not run the snippet: ${code.detail || code.reason}.`,
    });
  }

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
    - (failed.length * 0.25)
    - (warnings.length * 0.05)));

  return {
    checks,
    confidence: Number(confidence.toFixed(2)),
    verified: failed.length === 0 && (Boolean(knowledge) || sources.length > 0 || Boolean(plan.mathResult?.ok) || Boolean(plan.codeCheck?.ok)),
  };
}
