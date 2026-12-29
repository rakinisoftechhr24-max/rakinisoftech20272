// Server-side SVG diagrams. Everything is generated from data the tutor already
// holds (a sampled expression, a knowledge entry's steps, a topic's structure), so a
// diagram can never show something the answer does not say. All text is escaped.
import { runAdvanced } from "./tools/advanced.js";

const PALETTE = ["#2563eb", "#0f766e", "#b45309", "#7c3aed", "#be123c", "#0369a1"];
const WIDTH = 720;
const HEIGHT = 420;
const PADDING = 48;

export function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrap(text, perLine = 30) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > perLine && line) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines;
}

function niceStep(range) {
  const rough = range / 8;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const candidates = [1, 2, 5, 10].map((value) => value * magnitude);
  return candidates.find((value) => value >= rough) || magnitude;
}

function formatTick(value) {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export async function plotDiagram({ expressions, from = -10, to = 10, points = 160, title }) {
  const list = (Array.isArray(expressions) ? expressions : [expressions]).filter(Boolean).slice(0, 4);
  if (list.length === 0) {
    const error = new Error("Give at least one expression to plot, for example x^2.");
    error.statusCode = 400;
    throw error;
  }

  const series = [];
  for (const expression of list) {
    const sampled = await runAdvanced({ operation: "sample", expression, from, to, points });
    if (!sampled.ok) {
      return { ok: false, reason: sampled.reason, detail: sampled.detail || "The expression could not be sampled." };
    }
    series.push({ expression: sampled.expression, latex: sampled.latex, points: sampled.points });
  }

  const allY = series.flatMap((entry) => entry.points.map((point) => point[1]));
  if (allY.length === 0) return { ok: false, reason: "no_points", detail: "The expressions produced no real values on this domain." };

  const yMin = Math.min(...allY);
  const yMax = Math.max(...allY);
  const span = yMax - yMin || 1;
  const low = yMin - span * 0.08;
  const high = yMax + span * 0.08;

  const plotWidth = WIDTH - PADDING * 2;
  const plotHeight = HEIGHT - PADDING * 2;
  const scaleX = (x) => PADDING + ((x - from) / (to - from || 1)) * plotWidth;
  const scaleY = (y) => PADDING + plotHeight - ((y - low) / (high - low || 1)) * plotHeight;

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(title || "Function plot")}" font-family="Inter, system-ui, sans-serif">`);
  parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`);
  if (title) parts.push(`<text x="${PADDING}" y="26" font-size="15" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);

  const stepX = niceStep(to - from);
  const stepY = niceStep(high - low);
  for (let x = Math.ceil(from / stepX) * stepX; x <= to; x += stepX) {
    const px = scaleX(x);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${PADDING}" x2="${px.toFixed(1)}" y2="${(PADDING + plotHeight).toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`);
    parts.push(`<text x="${px.toFixed(1)}" y="${(PADDING + plotHeight + 16).toFixed(1)}" font-size="11" fill="#475569" text-anchor="middle">${formatTick(x)}</text>`);
  }
  for (let y = Math.ceil(low / stepY) * stepY; y <= high; y += stepY) {
    const py = scaleY(y);
    parts.push(`<line x1="${PADDING}" y1="${py.toFixed(1)}" x2="${(PADDING + plotWidth).toFixed(1)}" y2="${py.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`);
    parts.push(`<text x="${(PADDING - 8).toFixed(1)}" y="${(py + 4).toFixed(1)}" font-size="11" fill="#475569" text-anchor="end">${formatTick(y)}</text>`);
  }

  if (low <= 0 && high >= 0) {
    parts.push(`<line x1="${PADDING}" y1="${scaleY(0).toFixed(1)}" x2="${(PADDING + plotWidth).toFixed(1)}" y2="${scaleY(0).toFixed(1)}" stroke="#94a3b8" stroke-width="1.5"/>`);
  }
  if (from <= 0 && to >= 0) {
    parts.push(`<line x1="${scaleX(0).toFixed(1)}" y1="${PADDING}" x2="${scaleX(0).toFixed(1)}" y2="${(PADDING + plotHeight).toFixed(1)}" stroke="#94a3b8" stroke-width="1.5"/>`);
  }

  series.forEach((entry, index) => {
    const color = PALETTE[index % PALETTE.length];
    const segments = [];
    let current = [];
    for (const [x, y] of entry.points) {
      const jump = current.length > 0 && Math.abs(y - current[current.length - 1][1]) > (high - low) * 0.6;
      if (jump) {
        if (current.length > 1) segments.push(current);
        current = [];
      }
      current.push([x, y]);
    }
    if (current.length > 1) segments.push(current);
    for (const segment of segments) {
      const d = segment.map(([x, y], position) => `${position === 0 ? "M" : "L"}${scaleX(x).toFixed(1)} ${scaleY(y).toFixed(1)}`).join(" ");
      parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>`);
    }
    parts.push(`<g><rect x="${PADDING + index * 150}" y="${HEIGHT - 26}" width="12" height="12" rx="2" fill="${color}"/><text x="${PADDING + index * 150 + 18}" y="${HEIGHT - 16}" font-size="12" fill="#0f172a">y = ${escapeXml(entry.expression)}</text></g>`);
  });

  parts.push(`<text x="${(PADDING + plotWidth).toFixed(1)}" y="${(PADDING + plotHeight + 32).toFixed(1)}" font-size="11" fill="#64748b" text-anchor="end">x</text>`);
  parts.push("</svg>");
  return { ok: true, kind: "plot", svg: parts.join(""), meta: { expressions: series.map((entry) => entry.expression), domain: [from, to] } };
}

export function flowDiagram({ title, steps = [] }) {
  const items = (Array.isArray(steps) ? steps : []).map((step) => String(step).trim()).filter(Boolean).slice(0, 8);
  if (items.length === 0) {
    const error = new Error("A flowchart needs at least one step.");
    error.statusCode = 400;
    throw error;
  }
  const boxHeight = 56;
  const gap = 26;
  const height = PADDING * 2 + items.length * boxHeight + (items.length - 1) * gap;
  const width = WIDTH;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title || "Flowchart")}" font-family="Inter, system-ui, sans-serif">`);
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  if (title) parts.push(`<text x="${PADDING}" y="28" font-size="15" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);
  let y = title ? PADDING + 8 : PADDING / 2;
  items.forEach((item, index) => {
    const lines = wrap(item, 46).slice(0, 3);
    parts.push(`<rect x="${PADDING}" y="${y}" width="${width - PADDING * 2}" height="${boxHeight}" rx="10" fill="${index === 0 ? "#eff6ff" : "#f8fafc"}" stroke="${index === 0 ? "#2563eb" : "#cbd5e1"}" stroke-width="1.5"/>`);
    parts.push(`<circle cx="${PADDING + 22}" cy="${y + boxHeight / 2}" r="13" fill="${index === 0 ? "#2563eb" : "#64748b"}"/>`);
    parts.push(`<text x="${PADDING + 22}" y="${y + boxHeight / 2 + 4}" font-size="12" font-weight="600" fill="#ffffff" text-anchor="middle">${index + 1}</text>`);
    lines.forEach((line, lineIndex) => {
      parts.push(`<text x="${PADDING + 46}" y="${y + 24 + lineIndex * 16}" font-size="13" fill="#0f172a">${escapeXml(line)}</text>`);
    });
    if (index < items.length - 1) {
      const arrowTop = y + boxHeight;
      parts.push(`<line x1="${width / 2}" y1="${arrowTop}" x2="${width / 2}" y2="${arrowTop + gap - 8}" stroke="#94a3b8" stroke-width="2"/>`);
      parts.push(`<path d="M${width / 2 - 5} ${arrowTop + gap - 12} L${width / 2} ${arrowTop + gap - 2} L${width / 2 + 5} ${arrowTop + gap - 12} Z" fill="#94a3b8"/>`);
    }
    y += boxHeight + gap;
  });
  parts.push("</svg>");
  return { ok: true, kind: "flow", svg: parts.join(""), meta: { steps: items.length } };
}

export function conceptDiagram({ title, center, branches = [] }) {
  const hub = String(center || title || "Topic").slice(0, 60);
  const nodes = (Array.isArray(branches) ? branches : []).map((branch) => (
    typeof branch === "string" ? { label: branch } : { label: String(branch?.label || ""), children: branch?.children }
  )).filter((branch) => branch.label).slice(0, 6);
  if (nodes.length === 0) {
    const error = new Error("A concept map needs at least one branch.");
    error.statusCode = 400;
    throw error;
  }

  const width = 900;
  const height = 560;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = 170;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title || "Concept map")}" font-family="Inter, system-ui, sans-serif">`);
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  if (title) parts.push(`<text x="${PADDING}" y="28" font-size="15" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);

  const positions = nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / nodes.length - Math.PI / 2;
    return { node, x: centerX + Math.cos(angle) * radius * 1.7, y: centerY + Math.sin(angle) * radius };
  });

  for (const position of positions) {
    parts.push(`<line x1="${centerX}" y1="${centerY}" x2="${position.x.toFixed(1)}" y2="${position.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="1.6"/>`);
  }

  positions.forEach((position, index) => {
    const color = PALETTE[index % PALETTE.length];
    const lines = wrap(position.node.label, 18).slice(0, 2);
    const boxWidth = 168;
    const boxHeight = lines.length > 1 ? 54 : 40;
    parts.push(`<rect x="${(position.x - boxWidth / 2).toFixed(1)}" y="${(position.y - boxHeight / 2).toFixed(1)}" width="${boxWidth}" height="${boxHeight}" rx="9" fill="#ffffff" stroke="${color}" stroke-width="1.6"/>`);
    lines.forEach((line, lineIndex) => {
      parts.push(`<text x="${position.x.toFixed(1)}" y="${(position.y - (lines.length - 1) * 8 + lineIndex * 16 + 5).toFixed(1)}" font-size="12" fill="#0f172a" text-anchor="middle">${escapeXml(line)}</text>`);
    });
    const children = Array.isArray(position.node.children) ? position.node.children.slice(0, 3) : [];
    children.forEach((child, childIndex) => {
      const offset = 26 + childIndex * 20;
      const childY = position.y + boxHeight / 2 + offset;
      parts.push(`<line x1="${position.x.toFixed(1)}" y1="${(position.y + boxHeight / 2).toFixed(1)}" x2="${position.x.toFixed(1)}" y2="${(childY - 6).toFixed(1)}" stroke="${color}" stroke-width="1.2" stroke-dasharray="3 3"/>`);
      parts.push(`<text x="${position.x.toFixed(1)}" y="${childY.toFixed(1)}" font-size="11" fill="#475569" text-anchor="middle">${escapeXml(String(child).slice(0, 34))}</text>`);
    });
  });

  parts.push(`<ellipse cx="${centerX}" cy="${centerY}" rx="104" ry="46" fill="#1d4ed8"/>`);
  wrap(hub, 16).slice(0, 2).forEach((line, index, all) => {
    parts.push(`<text x="${centerX}" y="${centerY - (all.length - 1) * 8 + index * 16 + 5}" font-size="13" font-weight="600" fill="#ffffff" text-anchor="middle">${escapeXml(line)}</text>`);
  });
  parts.push("</svg>");
  return { ok: true, kind: "concept", svg: parts.join(""), meta: { branches: nodes.length } };
}

export async function buildDiagram(request) {
  const kind = String(request?.kind || "").trim();
  if (kind === "plot") return plotDiagram(request);
  if (kind === "flow") return flowDiagram(request);
  if (kind === "concept") return conceptDiagram(request);
  const error = new Error("Use kind 'plot', 'flow' or 'concept'.");
  error.statusCode = 400;
  throw error;
}
