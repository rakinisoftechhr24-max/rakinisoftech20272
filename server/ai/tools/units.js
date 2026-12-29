// Dimensional analysis without a CAS: a small, explicit unit table and a parser for
// products, quotients and integer powers. Anything outside the table is refused
// rather than guessed, because a wrong dimension is worse than no answer.
const DIMENSIONS = ["L", "M", "T", "I", "K", "N", "J"];

const UNITS = {
  m: { dims: { L: 1 }, factor: 1, quantity: "length" },
  cm: { dims: { L: 1 }, factor: 0.01, quantity: "length" },
  mm: { dims: { L: 1 }, factor: 0.001, quantity: "length" },
  km: { dims: { L: 1 }, factor: 1000, quantity: "length" },
  s: { dims: { T: 1 }, factor: 1, quantity: "time" },
  ms: { dims: { T: 1 }, factor: 0.001, quantity: "time" },
  min: { dims: { T: 1 }, factor: 60, quantity: "time" },
  h: { dims: { T: 1 }, factor: 3600, quantity: "time" },
  kg: { dims: { M: 1 }, factor: 1, quantity: "mass" },
  g: { dims: { M: 1 }, factor: 0.001, quantity: "mass" },
  A: { dims: { I: 1 }, factor: 1, quantity: "electric current" },
  mA: { dims: { I: 1 }, factor: 0.001, quantity: "electric current" },
  K: { dims: { K: 1 }, factor: 1, quantity: "temperature" },
  mol: { dims: { N: 1 }, factor: 1, quantity: "amount of substance" },
  cd: { dims: { J: 1 }, factor: 1, quantity: "luminous intensity" },
  Hz: { dims: { T: -1 }, factor: 1, quantity: "frequency" },
  N: { dims: { M: 1, L: 1, T: -2 }, factor: 1, quantity: "force" },
  J: { dims: { M: 1, L: 2, T: -2 }, factor: 1, quantity: "energy" },
  W: { dims: { M: 1, L: 2, T: -3 }, factor: 1, quantity: "power" },
  Pa: { dims: { M: 1, L: -1, T: -2 }, factor: 1, quantity: "pressure" },
  C: { dims: { I: 1, T: 1 }, factor: 1, quantity: "charge" },
  V: { dims: { M: 1, L: 2, T: -3, I: -1 }, factor: 1, quantity: "potential difference" },
  ohm: { dims: { M: 1, L: 2, T: -3, I: -2 }, factor: 1, quantity: "resistance" },
  F: { dims: { M: -1, L: -2, T: 4, I: 2 }, factor: 1, quantity: "capacitance" },
  H: { dims: { M: 1, L: 2, T: -2, I: -2 }, factor: 1, quantity: "inductance" },
  T: { dims: { M: 1, T: -2, I: -1 }, factor: 1, quantity: "magnetic flux density" },
  Wb: { dims: { M: 1, L: 2, T: -2, I: -1 }, factor: 1, quantity: "magnetic flux" },
  rad: { dims: {}, factor: 1, quantity: "angle" },
  deg: { dims: {}, factor: Math.PI / 180, quantity: "angle" },
};

export const UNIT_NAMES = Object.keys(UNITS);

function emptyDims() {
  return { L: 0, M: 0, T: 0, I: 0, K: 0, N: 0, J: 0 };
}

function addDims(target, source, power) {
  for (const dimension of DIMENSIONS) {
    target[dimension] += (source[dimension] || 0) * power;
  }
}

function formatDims(dims) {
  const parts = DIMENSIONS
    .filter((dimension) => dims[dimension] !== 0)
    .map((dimension) => `${dimension}${dims[dimension] === 1 ? "" : `^${dims[dimension]}`}`);
  return parts.length ? parts.join(" ") : "dimensionless";
}

function quantityFor(dims) {
  const match = Object.values(UNITS).find((unit) => DIMENSIONS.every((dimension) => (unit.dims[dimension] || 0) === dims[dimension]));
  return match ? match.quantity : null;
}

export function parseUnits(expression) {
  const text = String(expression || "")
    .replace(/[·×]/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "")
    .trim();
  if (!text) return { ok: false, reason: "An expression with units is required." };
  if (text.length > 120) return { ok: false, reason: "The unit expression is too long." };
  if (/[()]/.test(text)) return { ok: false, reason: "Parentheses are not supported in unit expressions." };

  const dims = emptyDims();
  let factor = 1;
  let sign = 1;
  let index = 0;
  let expectUnit = true;

  while (index < text.length) {
    const char = text[index];
    if (char === "*" || char === "/") {
      sign = char === "/" ? -1 : 1;
      expectUnit = true;
      index += 1;
      continue;
    }
    if (!expectUnit) return { ok: false, reason: "Units must be separated by * or /." };
    const match = text.slice(index).match(/^([A-Za-z]+)(?:\^(-?\d{1,2}))?/);
    if (!match) return { ok: false, reason: `Could not read the unit near "${text.slice(index, index + 12)}".` };
    const name = match[1];
    const unit = UNITS[name];
    if (!unit) return { ok: false, reason: `The unit "${name}" is not in the supported list.` };
    const power = (match[2] ? Number(match[2]) : 1) * sign;
    addDims(dims, unit.dims, power);
    factor *= unit.factor ** power;
    index += match[0].length;
    expectUnit = false;
    sign = 1;
  }

  for (const dimension of DIMENSIONS) {
    if (!Number.isInteger(dims[dimension])) return { ok: false, reason: "Fractional powers are not supported." };
  }

  return {
    ok: true,
    expression: String(expression).trim(),
    dimensions: dims,
    readable: formatDims(dims),
    quantity: quantityFor(dims),
    siFactor: Number(factor.toPrecision(10)),
    units: [...new Set(text.match(/[A-Za-z]+/g) || [])],
  };
}

// A student may name the quantity ("force") instead of a unit symbol ("N"), so a
// quantity name is resolved to the dimensions of its SI unit before parsing.
const QUANTITY_DIMS = new Map(
  Object.values(UNITS).map((unit) => [unit.quantity, unit.dims]),
);

function parseSide(value) {
  const name = String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  const dims = QUANTITY_DIMS.get(name);
  if (dims) {
    const full = { ...emptyDims(), ...dims };
    return {
      ok: true,
      expression: String(value).trim(),
      dimensions: full,
      readable: formatDims(full),
      quantity: name,
      siFactor: 1,
      units: [],
    };
  }
  return parseUnits(value);
}

export function checkUnits(left, right) {
  const first = parseSide(left);
  if (!first.ok) return { ok: false, reason: first.reason, side: "left" };
  const second = parseSide(right);
  if (!second.ok) return { ok: false, reason: second.reason, side: "right" };

  const consistent = DIMENSIONS.every((dimension) => first.dimensions[dimension] === second.dimensions[dimension]);
  return {
    ok: true,
    consistent,
    left: { expression: first.expression, readable: first.readable, quantity: first.quantity },
    right: { expression: second.expression, readable: second.readable, quantity: second.quantity },
    detail: consistent
      ? `Both sides have dimensions ${first.readable}${first.quantity ? ` (${first.quantity})` : ""}.`
      : `Left side is ${first.readable} but right side is ${second.readable}, so the equation is not dimensionally consistent.`,
  };
}

export function unitCatalog() {
  return Object.entries(UNITS).map(([symbol, unit]) => ({
    symbol,
    quantity: unit.quantity,
    dimensions: formatDims({ ...emptyDims(), ...unit.dims }),
  }));
}
