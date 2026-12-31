// Routing and answer composition for the College Administrator AI. The model, when
// one is configured, may choose which report to run and may write the prose around
// the figures — but the figures come from the tools, and a narrative that contains a
// number the query did not return is thrown away.
import { ADMIN_TOOLS, TOOL_BY_ID, MAX_ROWS, classLookup, findAcademicYear, findClass, findMonth, money } from "./tools.js";
import { canErp, institutionalRoleOf } from "../erpAccess.js";
import { chatComplete } from "../providers.js";
import { configuredSync } from "../model/index.js";

export function toolsFor(identity) {
  return ADMIN_TOOLS
    .filter((tool) => canErp(identity, tool.capability))
    .map(({ id, label, capability, keywords }) => ({ id, label, capability, keywords }));
}

export function detectFramework(question) {
  const text = String(question || "").toLowerCase();
  for (const id of ["naac", "nba", "aicte", "ugc", "nirf", "aishe"]) {
    if (new RegExp(`\\b${id}\\b`).test(text)) return id;
  }
  if (/university report|affiliation/.test(text)) return "university";
  if (/board report|board examination/.test(text)) return "board";
  return "";
}

function scoreTool(tool, text) {
  let score = 0;
  for (const keyword of tool.keywords) {
    if (text.includes(keyword)) score += keyword.split(" ").length * 2;
  }
  for (const pattern of tool.patterns || []) {
    if (pattern.test(text)) score += 6;
  }
  return score;
}

async function modelRoute(identity, question, allowed) {
  const catalogue = allowed.map((tool) => `${tool.id}: ${tool.label} (${tool.keywords.slice(0, 4).join(", ")})`).join("\n");
  try {
    const { content } = await chatComplete([
      {
        role: "system",
        content: [
          "You route a college administrator's question to one reporting tool.",
          "Reply with JSON only, no prose, no code fence:",
          '{"toolId":"<one id from the list or empty>","className":"<class mentioned or empty>","framework":"<naac|nba|aicte|ugc|nirf|aishe|university|board or empty>"}',
          "Use an empty toolId when no tool answers the question. Never invent a tool id.",
          "Tools:",
          catalogue,
        ].join("\n"),
      },
      { role: "user", content: String(question).slice(0, 600) },
    ], { temperature: 0, maxTokens: 120 });
    const match = String(content || "").match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    return {
      toolId: String(parsed.toolId || "").trim(),
      className: String(parsed.className || "").trim(),
      framework: String(parsed.framework || "").trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export async function routeQuestion(identity, question) {
  const text = String(question || "").toLowerCase();
  const classes = await classLookup(identity);
  const classMatch = findClass(question, classes);
  const params = {
    classId: classMatch ? classMatch.id : "",
    className: classMatch ? classMatch.name : "",
    month: findMonth(question),
    academicYear: findAcademicYear(question),
    framework: detectFramework(question),
    threshold: /(\d{2})\s*%/.test(text) ? Number(text.match(/(\d{2})\s*%/)[1]) : 0,
  };
  if (/\boverdue\b/.test(text)) params.status = "overdue";
  else if (/\bpartial\b/.test(text)) params.status = "partial";

  const allowed = ADMIN_TOOLS.filter((tool) => canErp(identity, tool.capability));
  const ranked = allowed
    .map((tool) => ({ tool, score: scoreTool(tool, text) }))
    .sort((a, b) => b.score - a.score);

  if (configuredSync()) {
    const modelPick = await modelRoute(identity, question, allowed);
    const picked = modelPick?.toolId ? TOOL_BY_ID.get(modelPick.toolId) : null;
    if (picked && canErp(identity, picked.capability)) {
      const namedClass = modelPick.className
        ? classes.find((klass) => klass.name.toLowerCase() === modelPick.className.toLowerCase())
        : null;
      return {
        tool: picked,
        params: {
          ...params,
          classId: namedClass ? namedClass.id : params.classId,
          className: namedClass ? namedClass.name : params.className,
          framework: modelPick.framework || params.framework,
        },
        alternatives: ranked.slice(0, 3).filter((entry) => entry.score > 0).map((entry) => entry.tool.id),
        source: "model",
      };
    }
  }

  const best = ranked[0];
  if (!best || best.score === 0) {
    return {
      tool: null,
      params,
      alternatives: ranked.filter((entry) => entry.score > 0).slice(0, 4).map((entry) => entry.tool.id),
      source: "keywords",
    };
  }
  return {
    tool: best.tool,
    params,
    alternatives: ranked.slice(1, 4).filter((entry) => entry.score > 0).map((entry) => entry.tool.id),
    source: "keywords",
  };
}

/* ------------------------------------------------------------------ */
/* Answer                                                              */
/* ------------------------------------------------------------------ */

function numbersIn(text) {
  return (String(text).match(/-?\d[\d,]*(?:\.\d+)?/g) || [])
    .map((value) => Number(value.replace(/,/g, "")))
    .filter((value) => Number.isFinite(value));
}

function payloadNumbers(result) {
  const values = new Set();
  const add = (value) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      values.add(Math.round(value * 100) / 100);
      values.add(Math.round(value));
    }
  };
  for (const value of Object.values(result.totals || {})) add(value);
  for (const row of (result.rows || []).slice(0, MAX_ROWS)) {
    for (const value of Object.values(row)) {
      if (typeof value === "number") add(value);
      if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) add(Number(value.slice(0, 4)));
    }
  }
  return values;
}

// A narrative may only use figures the query returned. Percentages and money are
// derived from those figures, so they are allowed when they are simple ratios of
// known values; anything else means the model invented a number.
export function verifyNarrative(narrative, result) {
  const known = payloadNumbers(result);
  const allowed = new Set(known);
  for (const value of known) {
    if (value > 0 && value <= 100) allowed.add(value);
  }
  const suspicious = numbersIn(narrative).filter((value) => {
    const rounded = Math.round(value * 100) / 100;
    if (allowed.has(rounded) || allowed.has(Math.round(value))) return false;
    if (value >= 1900 && value <= 2100) return false;
    return true;
  });
  return { ok: suspicious.length === 0, unsupported: [...new Set(suspicious)].slice(0, 6) };
}

function cellText(value, column) {
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (column.money) return money(value);
  if (column.percent) return `${value}%`;
  if (column.boolean) return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function tableMarkdown(result, limit = 12) {
  if (!result.rows?.length) return "";
  const head = result.columns.map((column) => column.label);
  const rows = result.rows.slice(0, limit).map((row) => result.columns.map((column) => cellText(row[column.key], column)));
  const lines = [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`];
  for (const row of rows) lines.push(`| ${row.join(" | ")} |`);
  if (result.rows.length > limit) lines.push(`_Showing ${limit} of ${result.rows.length} rows. Export the report for the full list._`);
  return lines.join("\n");
}

async function narrativeFor(question, result) {
  if (!configuredSync()) return null;
  const facts = { title: result.title, totals: result.totals, rows: result.rows.slice(0, 25) };
  try {
    const { content } = await chatComplete([
      {
        role: "system",
        content: [
          "You write a short briefing for a college administrator using ONLY the JSON facts supplied.",
          "Never add a number that is not in the facts. Never name a student who is not in the rows.",
          "Do not guess causes. Three sentences at most. End with the single most useful next action.",
          "If the facts are empty, say that no records matched.",
        ].join(" "),
      },
      { role: "user", content: `Question: ${question}\nFacts: ${JSON.stringify(facts).slice(0, 6000)}` },
    ], { temperature: 0, maxTokens: 260 });
    const narrative = String(content || "").trim();
    if (!narrative) return null;
    const check = verifyNarrative(narrative, result);
    return check.ok ? { narrative, verified: true } : { narrative: null, verified: false, unsupported: check.unsupported };
  } catch {
    return null;
  }
}

export async function answerAdminQuestion(identity, question, { includeNarrative = true } = {}) {
  const text = String(question || "").trim();
  if (!text) {
    const error = new Error("Ask a question about admissions, fees, examinations, students or accreditation.");
    error.statusCode = 400;
    throw error;
  }
  const routed = await routeQuestion(identity, text);
  if (!routed.tool) {
    return {
      answer: "I can report on admissions, fees, examination forms, attendance, faculty and accreditation readiness from this college's records. I could not match that question to a report, so I will not guess.",
      table: null,
      meta: {
        assistant: "college-administrator",
        role: institutionalRoleOf(identity),
        matched: false,
        suggestions: toolsFor(identity).map((tool) => tool.label).slice(0, 8),
        model: configuredSync(),
      },
    };
  }
  const result = await routed.tool.run(identity, routed.params);
  const narrative = includeNarrative ? await narrativeFor(text, result) : null;
  const answer = [narrative?.narrative, result.answer, tableMarkdown(result)].filter(Boolean).join("\n\n");
  return {
    answer,
    table: {
      title: result.title,
      columns: result.columns,
      rows: result.rows.slice(0, MAX_ROWS),
      totals: result.totals,
      truncated: Boolean(result.truncated),
    },
    meta: {
      assistant: "college-administrator",
      role: institutionalRoleOf(identity),
      matched: true,
      tool: routed.tool.id,
      toolLabel: routed.tool.label,
      routedBy: routed.source,
      params: routed.params,
      rowCount: result.rows.length,
      totals: result.totals,
      sources: result.sources.slice(0, 40),
      narrative: narrative ? (narrative.verified ? "model" : "rejected") : configuredSync() ? "unavailable" : "none",
      narrativeRejected: narrative && !narrative.verified ? narrative.unsupported : null,
      model: configuredSync(),
      generatedAt: new Date().toISOString(),
      extra: result.extra || null,
    },
  };
}

export async function runAdminTool(identity, toolId, params = {}) {
  const tool = TOOL_BY_ID.get(toolId);
  if (!tool) {
    const error = new Error(`Unknown report "${toolId}".`);
    error.statusCode = 404;
    throw error;
  }
  if (!canErp(identity, tool.capability)) {
    const error = new Error("Your role does not permit this report.");
    error.statusCode = 403;
    error.code = "role_not_permitted";
    throw error;
  }
  return { tool: { id: tool.id, label: tool.label }, result: await tool.run(identity, params) };
}
