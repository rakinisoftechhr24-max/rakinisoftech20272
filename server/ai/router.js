import { AGENTS_BY_ID, agentsForSubject } from "./agents.js";

// Secondary agents join when their subject is genuinely implicated, not just
// mentioned: the threshold keeps a passing reference from changing the answer.
const SECONDARY_RATIO = 0.55;

export function routeAgents(classification, preferred = null) {
  // A student who picked a teacher gets that teacher, not the default one for the
  // subject: the choice is theirs and the prompt follows it.
  const primary = (preferred && AGENTS_BY_ID.get(preferred))
    || agentsForSubject(classification.subject)[0]
    || AGENTS_BY_ID.get(classification.agent)
    || AGENTS_BY_ID.get("general");

  const alternatives = classification.alternatives || [];
  const topScore = Math.max(0, ...alternatives.map((item) => item.score));
  const collaborators = alternatives
    .filter((alternative) => topScore > 0 && alternative.score / topScore >= SECONDARY_RATIO)
    .map((alternative) => agentsForSubject(alternative.subject)[0])
    .filter((agent) => agent && agent.id !== primary.id);

  return {
    agents: [primary, ...collaborators],
    primary,
    multiAgent: collaborators.length > 0,
  };
}

export function agentPrompt(agents, { mode, modeHint, level, language, profile }) {
  const parts = agents.map((agent) => agent.systemPrompt);
  if (modeHint) parts.push(`Teaching mode: ${mode} — ${modeHint}`);
  parts.push(`Student level: ${level}. Answer language: ${language}.`);
  if (profile) {
    const weak = (profile.weakTopics || []).slice(0, 5);
    const strong = (profile.strongTopics || []).slice(0, 5);
    if (weak.length) parts.push(`Known weak topics to reinforce: ${weak.join(", ")}.`);
    if (strong.length) parts.push(`Already strong in: ${strong.join(", ")}; do not over-explain these.`);
    if (profile.goals) parts.push(`Student goal: ${profile.goals}.`);
  }
  if (agents.length > 1) {
    parts.push(`This question spans ${agents.map((agent) => agent.name).join(" and ")}. Answer each part under its own heading and state how the parts connect.`);
  }
  return parts.join("\n\n");
}

export function agentSummary(agents) {
  return agents.map(({ id, name, tagline, icon }) => ({ id, name, tagline, icon }));
}
