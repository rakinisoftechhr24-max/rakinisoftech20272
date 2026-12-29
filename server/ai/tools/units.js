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

// The abstract letters above map onto SI base symbols, so a check reads
// "kg·m·s^-2" rather than "M L T^-2".
const BASE_SYMBOLS = { L: "m", M: "kg", T: "s", I: "A", K: "K", N: "mol", J: "cd" };

function formatBase(dims) {
  const parts = DIMENSIONS
    .filter((dimension) => dims[dimension] !== 0)
    .map((dimension) => `${BASE_SYMBOLS[dimension]}${dims[dimension] === 1 ? "" : `^${dims[dimension]}`}`);
  return parts.length ? parts.join("·") : "dimensionless";
}

function sameDims(first, second) {
  return DIMENSIONS.every((dimension) => first[dimension] === second[dimension]);
}

// Products and quotients build one term; "+" and "-" start a new one. Every term of
// a sum must carry the same dimensions, which is the check a student's equation
// needs: "kg*m/s^2 + N" is fine, "J + N" is not.
export function parseUnits(expression) {
  const text = String(expression || "")
    .replace(/[·×]/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "")
    .trim();
  if (!text) return { ok: false, reason: "An expression with units is required." };
  if (text.length > 120) return { ok: false, reason: "The unit expression is too long." };
  if (/[()]/.test(text)) return { ok: false, reason: "Parentheses are not supported in unit expressions." };

  const terms = [];
  let current = { dims: emptyDims(), factor: 1, sign: 1 };
  let sign = 1;
  let index = 0;
  let expectUnit = true;

  while (index < text.length) {
    const char = text[index];
    if (char === "+" || char === "-") {
      if (expectUnit) return { ok: false, reason: "A sum needs a unit on both sides of + or -." };
      terms.push(current);
      current = { dims: emptyDims(), factor: 1, sign: char === "-" ? -1 : 1 };
      sign = 1;
      expectUnit = true;
      index += 1;
      continue;
    }
    if (char === "*" || char === "/") {
      if (expectUnit) return { ok: false, reason: "A unit must come before * or /." };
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
    addDims(current.dims, unit.dims, power);
    current.factor *= unit.factor ** power;
    index += match[0].length;
    expectUnit = false;
    sign = 1;
  }
  if (expectUnit) return { ok: false, reason: "The expression ends where a unit was expected." };
  terms.push(current);

  for (const dimension of DIMENSIONS) {
    for (const term of terms) {
      if (!Number.isInteger(term.dims[dimension])) return { ok: false, reason: "Fractional powers are not supported." };
    }
  }

  const first = terms[0];
  const consistentTerms = terms.every((term) => sameDims(term.dims, first.dims));
  return {
    ok: true,
    expression: String(expression).trim(),
    dimensions: first.dims,
    readable: formatDims(first.dims),
    base: formatBase(first.dims),
    quantity: quantityFor(first.dims),
    siFactor: terms.length === 1 ? first.factor : null,
    units: [...new Set(text.match(/[A-Za-z]+/g) || [])],
    termCount: terms.length,
    consistentTerms,
    terms: terms.map((term) => ({
      readable: formatDims(term.dims),
      base: formatBase(term.dims),
      sign: term.sign,
    })),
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
      base: formatBase(full),
      quantity: name,
      siFactor: 1,
      units: [],
      termCount: 1,
      consistentTerms: true,
      terms: [{ readable: formatDims(full), base: formatBase(full), sign: 1 }],
    };
  }
  return parseUnits(value);
}

export function checkUnits(left, right) {
  const first = parseSide(left);
  if (!first.ok) return { ok: false, reason: first.reason, side: "left" };
  const second = parseSide(right);
  if (!second.ok) return { ok: false, reason: second.reason, side: "right" };

  const leftSummary = { expression: first.expression, readable: first.readable, base: first.base, quantity: first.quantity, terms: first.terms };
  const rightSummary = { expression: second.expression, readable: second.readable, base: second.base, quantity: second.quantity, terms: second.terms };

  if (!first.consistentTerms || !second.consistentTerms) {
    const broken = !first.consistentTerms ? leftSummary : rightSummary;
    return {
      ok: true,
      consistent: false,
      left: leftSummary,
      right: rightSummary,
      detail: `The terms of "${broken.expression}" have different dimensions (${broken.terms.map((term) => term.readable).join(", ")}), so they cannot be added.`,
    };
  }

  const consistent = sameDims(first.dimensions, second.dimensions);
  return {
    ok: true,
    consistent,
    left: leftSummary,
    right: rightSummary,
    detail: consistent
      ? `Both sides have dimensions ${first.base}${first.quantity ? ` (${first.quantity})` : ""}.`
      : `Left side is ${first.base} but right side is ${second.base}, so the equation is not dimensionally consistent.`,
  };
}

// A numeric conversion is the same ratio of SI factors the dimension check uses,
// refused when the units measure different quantities.
export function convertUnits({ value, from, to } = {}) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return { ok: false, reason: "Give a numeric value to convert." };
  const source = parseSide(from);
  if (!source.ok) return { ok: false, reason: source.reason, side: "from" };
  const target = parseSide(to);
  if (!target.ok) return { ok: false, reason: target.reason, side: "to" };
  if (!sameDims(source.dimensions, target.dimensions)) {
    return {
      ok: false,
      reason: `"${from}" and "${to}" measure different quantities (${source.readable} vs ${target.readable}).`,
    };
  }
  const factor = source.siFactor / target.siFactor;
  const result = Number((amount * factor).toPrecision(12));
  return {
    ok: true,
    value: amount,
    from,
    to,
    factor: Number(factor.toPrecision(12)),
    result,
    detail: `${amount} ${from} equals ${result} ${to}.`,
  };
}

export function unitCatalog() {
  return Object.entries(UNITS).map(([symbol, unit]) => ({
    symbol,
    quantity: unit.quantity,
    dimensions: formatDims({ ...emptyDims(), ...unit.dims }),
    base: formatBase({ ...emptyDims(), ...unit.dims }),
  }));
}
