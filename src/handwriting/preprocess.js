const INK = "#0f172a";

export function strokeBounds(stroke) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of stroke.points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  if (!Number.isFinite(minX)) return { x0: 0, y0: 0, x1: 0, y1: 0, width: 0, height: 0 };
  return { x0: minX, y0: minY, x1: maxX, y1: maxY, width: maxX - minX, height: maxY - minY };
}

export function boundsOf(strokes) {
  const boxes = strokes.map(strokeBounds);
  if (!boxes.length) return { x0: 0, y0: 0, x1: 0, y1: 0, width: 0, height: 0 };
  const x0 = Math.min(...boxes.map((box) => box.x0));
  const y0 = Math.min(...boxes.map((box) => box.y0));
  const x1 = Math.max(...boxes.map((box) => box.x1));
  const y1 = Math.max(...boxes.map((box) => box.y1));
  return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0 };
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function mergeBoxes(a, b) {
  const x0 = Math.min(a.x0, b.x0);
  const y0 = Math.min(a.y0, b.y0);
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0 };
}

// Strokes belong to the same line when their vertical spans overlap; the
// tallest strokes of a line (ascenders, brackets) anchor the band.
export function groupLines(strokes) {
  const items = strokes
    .map((stroke) => ({ stroke, box: strokeBounds(stroke) }))
    .filter((item) => item.box.width > 0 || item.box.height > 0)
    .sort((a, b) => a.box.y0 - b.box.y0);

  const lines = [];
  for (const item of items) {
    const center = (item.box.y0 + item.box.y1) / 2;
    let target = null;
    for (const line of lines) {
      const overlap = Math.min(line.box.y1, item.box.y1) - Math.max(line.box.y0, item.box.y0);
      const smaller = Math.min(line.box.height || 1, item.box.height || 1);
      if (overlap > smaller * 0.35 || Math.abs(center - (line.box.y0 + line.box.y1) / 2) < smaller * 0.6) {
        target = line;
        break;
      }
    }
    if (target) {
      target.strokes.push(item.stroke);
      target.box = mergeBoxes(target.box, item.box);
    } else {
      lines.push({ strokes: [item.stroke], box: { ...item.box } });
    }
  }

  const ordered = lines.sort((a, b) => a.box.y0 - b.box.y0);
  const height = median(ordered.map((line) => line.box.height)) || 1;

  return ordered.map((line, index) => {
    const previous = ordered[index - 1];
    const gap = previous ? line.box.y0 - previous.box.y1 : 0;
    return {
      strokes: line.strokes,
      box: line.box,
      blankBefore: previous ? gap > height * 1.5 : false,
    };
  });
}

export function groupWords(lineStrokes, gapFactor = 0.45) {
  const items = lineStrokes
    .map((stroke) => ({ stroke, box: strokeBounds(stroke) }))
    .sort((a, b) => a.box.x0 - b.box.x0);
  if (!items.length) return [];

  const height = median(items.map((item) => item.box.height)) || 0.04;
  const words = [];
  for (const item of items) {
    const last = words[words.length - 1];
    const gap = last ? item.box.x0 - last.box.x1 : 0;
    if (last && gap <= Math.max(height * gapFactor, 0.012)) {
      last.strokes.push(item.stroke);
      last.box = mergeBoxes(last.box, item.box);
    } else {
      words.push({ strokes: [item.stroke], box: { ...item.box } });
    }
  }
  return words;
}

function rotatePoint(point, origin, radians) {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  return {
    x: origin.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: origin.y + dx * Math.sin(radians) + dy * Math.cos(radians),
    pressure: point.pressure,
  };
}

export function deskew(strokes) {
  let weighted = 0;
  let weight = 0;
  for (const stroke of strokes) {
    for (let index = 1; index < stroke.points.length; index += 1) {
      const a = stroke.points[index - 1];
      const b = stroke.points[index];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.004) continue;
      weighted += Math.atan2(dy, dx) * length;
      weight += length;
    }
  }
  if (!weight) return strokes;
  const angle = weighted / weight;
  if (Math.abs(angle) < 0.03 || Math.abs(angle) > 0.22) return strokes;

  const box = boundsOf(strokes);
  const origin = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  return strokes.map((stroke) => ({
    ...stroke,
    points: stroke.points.map((point) => rotatePoint(point, origin, -angle)),
  }));
}

function traceStroke(context, points, scale, strokeWidth) {
  if (!points.length) return;
  context.beginPath();
  const first = points[0];
  context.moveTo(first.x * scale, first.y * scale);
  if (points.length === 1) {
    context.lineTo(first.x * scale + 0.1, first.y * scale + 0.1);
    context.stroke();
    return;
  }
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midX = ((current.x + next.x) / 2) * scale;
    const midY = ((current.y + next.y) / 2) * scale;
    context.quadraticCurveTo(current.x * scale, current.y * scale, midX, midY);
  }
  const last = points[points.length - 1];
  context.lineTo(last.x * scale, last.y * scale);
  context.lineWidth = strokeWidth;
  context.stroke();
}

/**
 * Renders ink to a high-contrast canvas the recogniser can read. Strokes arrive
 * in normalised 0..1 board coordinates, so the same ink renders at any
 * resolution, padding, or stroke weight.
 */
export function renderStrokes(strokes, {
  width = 1,
  height = 1,
  scale = 1,
  padding = 16,
  strokeWidth = 3,
  normalizeHeight = 0,
} = {}) {
  const flat = strokes.flatMap((stroke) => stroke.points);
  if (!flat.length) return null;

  const box = boundsOf(strokes);
  const inkWidth = Math.max(box.width * width, 1);
  const inkHeight = Math.max(box.height * height, 1);

  let factor = 1;
  if (normalizeHeight && inkHeight > 0) {
    factor = Math.min(3, Math.max(0.6, normalizeHeight / inkHeight));
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round((inkWidth * factor + padding * 2) * scale);
  canvas.height = Math.round((inkHeight * factor + padding * 2) * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = INK;
  context.lineCap = "round";
  context.lineJoin = "round";

  const shifted = strokes.map((stroke) => ({
    ...stroke,
    points: stroke.points.map((point) => ({
      ...point,
      x: (point.x * width - box.x0 * width) * factor + padding,
      y: (point.y * height - box.y0 * height) * factor + padding,
    })),
  }));

  for (const stroke of shifted) {
    traceStroke(context, stroke.points, scale, strokeWidth * factor);
  }
  return canvas;
}
