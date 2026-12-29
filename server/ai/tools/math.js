import { spawn } from "node:child_process";
import { aiConfig } from "../config.js";

const SAFE_IDENTIFIERS = new Set([
  "x", "y", "z", "t", "n", "a", "b", "c", "k", "m", "u", "v", "w", "r", "s", "theta", "alpha", "beta",
  "pi", "E", "I", "oo", "sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
  "log", "ln", "exp", "Abs", "abs", "factorial", "Rational", "Symbol",
]);

const ALLOWED_CHARS = /^[A-Za-z0-9_+\-*/^(). ,=]*$/;
const OPERATIONS = new Set(["simplify", "expand", "factor", "derivative", "integrate", "solve", "evaluate", "limit", "verify"]);

let capabilities = null;

const PYTHON_SCRIPT = String.raw`
import json, sys

def emit(payload):
    print(json.dumps(payload))
    raise SystemExit(0)

try:
    from sympy import (symbols, sympify, simplify, expand, factor, diff, integrate,
                       solve, limit, latex, N, sqrt, sin, cos, tan, asin, acos, atan,
                       sinh, cosh, tanh, log, exp, pi, E, I, oo, Abs, factorial, Rational,
                       Symbol, srepr)
except Exception as error:
    emit({"ok": False, "reason": "sympy_missing", "detail": str(error)})

request = json.loads(sys.stdin.read())
allowed = set(request["allowed"])
expression = request["expression"]
operation = request["operation"]
variable = request.get("variable") or "x"

def parse(text):
    return sympify(text, locals={name: globals().get(name, Symbol(name)) for name in allowed}, evaluate=True)

try:
    x = Symbol(variable)
    extra = {name: globals().get(name, Symbol(name)) for name in allowed}
    extra[variable] = x
    expr = sympify(expression, locals=extra, evaluate=True)
except Exception as error:
    emit({"ok": False, "reason": "parse_error", "detail": str(error)[:300]})

steps = []
try:
    if operation == "simplify":
        result = simplify(expr)
    elif operation == "expand":
        result = expand(expr)
    elif operation == "factor":
        result = factor(expr)
    elif operation == "derivative":
        result = diff(expr, x)
        steps.append("differentiate with respect to " + variable)
    elif operation == "integrate":
        lower, upper = request.get("lower"), request.get("upper")
        if lower is not None and upper is not None:
            result = integrate(expr, (x, parse(str(lower)), parse(str(upper))))
            steps.append("definite integral from " + str(lower) + " to " + str(upper))
        else:
            result = integrate(expr, x)
            steps.append("antiderivative (constant of integration omitted)")
    elif operation == "solve":
        result = solve(expr, x)
        steps.append("solve for " + variable)
    elif operation == "evaluate":
        substitution = request.get("substitutions") or {}
        substituted = expr.subs({Symbol(key): parse(str(value)) for key, value in substitution.items()})
        result = N(substituted, 12)
        steps.append("numerical evaluation")
    elif operation == "limit":
        point = request.get("point") or "0"
        target = oo if str(point) == "oo" else -oo if str(point) == "-oo" else parse(str(point))
        result = limit(expr, x, target)
    elif operation == "verify":
        claim = sympify(request["claim"], locals=extra, evaluate=True)
        difference = simplify(expr - claim)
        emit({"ok": True, "verified": difference == 0, "difference": str(difference),
              "result": str(claim), "latex": latex(claim), "steps": ["subtract the claim from the expression and simplify"]})
    else:
        emit({"ok": False, "reason": "unsupported_operation", "detail": operation})

    payload = {"ok": True, "result": str(result), "latex": latex(result), "steps": steps}
    if operation == "solve":
        payload["solutions"] = [str(item) for item in result]
    emit(payload)
except Exception as error:
    emit({"ok": False, "reason": "computation_error", "detail": str(error)[:300]})
`;

const IMPLICIT_PRODUCT = [
  [/(\d)\s*([A-Za-z(])/g, "$1*$2"],
  [/([)\]])\s*(\()/g, "$1*$2"],
  [/(\))\s*([A-Za-z0-9])/g, "$1*$2"],
  [/([A-Za-z0-9])\s*([π])/g, "$1*pi"],
];

export function toSympySyntax(expression) {
  let text = String(expression || "")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/\^/g, "**")
    .replace(/\s+/g, " ")
    .trim();
  for (const [pattern, replacement] of IMPLICIT_PRODUCT) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

const LEADING_PHRASES = [
  /^(?:please|kindly)\s+/i,
  /^(?:what\s+is|what's|what\s+are|find|calculate|compute|evaluate|solve|tell\s+me|can\s+you|give\s+me|how\s+do\s+i|how\s+to)\s+/i,
  /^the\s+/i,
  /^(?:value|derivative|integral|antiderivative|solution|result|answer)\s+(?:of|to)\s+/i,
  /^(?:differentiate|integrate|simplify|expand|factorise|factorize|factor|solve)\s+(?:the\s+)?/i,
  /^for\s+/i,
  /^of\s+/i,
];

// Instructions about *how* to answer ("step by step", "show your working") are
// stripped from both ends, or they end up inside the expression and are refused.
const TRAILING_PHRASES = [
  /(?:step\s*[- ]?by\s*[- ]?step|with\s+(?:full\s+|all\s+|clear\s+)?steps?|show(?:ing)?\s+(?:me\s+)?(?:all\s+|the\s+|your\s+)*steps?|show(?:ing)?\s+(?:me\s+)?(?:all\s+|the\s+|your\s+)*work(?:ing)?|with\s+(?:the\s+)?(?:full\s+)?(?:solution|working)|in\s+(?:simple|plain)\s+(?:english|terms)|in\s+detail|for\s+me|please)$/i,
];

function cleanExpression(raw) {
  let text = String(raw || "").trim();
  for (let changed = true; changed;) {
    changed = false;
    for (const pattern of LEADING_PHRASES) {
      const next = text.replace(pattern, "").trim();
      if (next !== text) {
        text = next;
        changed = true;
      }
    }
    for (const pattern of TRAILING_PHRASES) {
      const next = text.replace(pattern, "").replace(/[.,;:?]+$/, "").trim();
      if (next !== text) {
        text = next;
        changed = true;
      }
    }
  }
  return text.replace(/[.,;:?]+$/, "").trim();
}

function runPython(payload) {
  return new Promise((resolve) => {
    const child = spawn("python3", ["-c", PYTHON_SCRIPT], { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), aiConfig.mathTimeoutMs);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, reason: "python_unavailable", detail: "python3 could not be started" });
    });
    child.on("close", () => {
      clearTimeout(timer);
      const line = stdout.trim().split("\n").filter(Boolean).pop();
      if (!line) {
        resolve({ ok: false, reason: "no_result", detail: stderr.slice(0, 300) || "the verifier produced no output" });
        return;
      }
      try {
        resolve(JSON.parse(line));
      } catch {
        resolve({ ok: false, reason: "bad_result", detail: line.slice(0, 300) });
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

export async function mathCapabilities() {
  if (capabilities) return capabilities;
  const probe = await runPython({ operation: "simplify", expression: "1+1", variable: "x", allowed: [] });
  capabilities = probe.reason === "sympy_missing"
    ? { available: false, engine: null, detail: "SymPy is not installed; run pip install sympy" }
    : probe.ok
      ? { available: true, engine: "sympy" }
      : { available: false, engine: null, detail: probe.detail || probe.reason };
  return capabilities;
}

export function sanitizeExpression(expression) {
  const text = String(expression || "").trim();
  if (!text) return { ok: false, reason: "An expression is required." };
  if (text.length > 400) return { ok: false, reason: "The expression is too long (400 characters maximum)." };
  if (!ALLOWED_CHARS.test(text)) return { ok: false, reason: "The expression contains characters that are not allowed." };
  const identifiers = text.match(/[A-Za-z_][A-Za-z0-9_]*/g) || [];
  const unknown = identifiers.find((name) => !SAFE_IDENTIFIERS.has(name)
    && !["pi", "E"].includes(name)
    && !(name.length === 1));
  if (unknown) return { ok: false, reason: `The symbol "${unknown}" is not supported.` };
  return { ok: true, text };
}

export async function runMath(request) {
  const operation = String(request.operation || "").trim();
  if (!OPERATIONS.has(operation)) {
    return { ok: false, reason: "unsupported_operation", detail: `Use one of: ${[...OPERATIONS].join(", ")}` };
  }
  const expression = sanitizeExpression(request.expression);
  if (!expression.ok) return { ok: false, reason: "invalid_expression", detail: expression.reason };
  if (request.claim !== undefined) {
    const claim = sanitizeExpression(request.claim);
    if (!claim.ok) return { ok: false, reason: "invalid_expression", detail: claim.reason };
  }
  const capability = await mathCapabilities();
  if (!capability.available) return { ok: false, reason: "math_engine_unavailable", detail: capability.detail };

  return runPython({
    operation,
    expression: toSympySyntax(expression.text),
    claim: request.claim === undefined ? undefined : toSympySyntax(request.claim),
    variable: /^[a-z]$/.test(String(request.variable || "x")) ? request.variable : "x",
    lower: request.lower === undefined ? undefined : toSympySyntax(request.lower),
    upper: request.upper === undefined ? undefined : toSympySyntax(request.upper),
    point: request.point,
    substitutions: request.substitutions,
    allowed: [...SAFE_IDENTIFIERS],
  });
}

const MATH_SUBJECTS = new Set(["mathematics", "physics", "chemistry", "engineering", "commerce"]);
const EXPRESSION_SHAPE = /[0-9]/;

// Words that mark a sentence rather than an expression. Without this guard
// "Plot y = x^2 - 4" is read as the equation "(Plot y) - (x^2 - 4)".
const PROSE = /\b(?:limit|approaches|tends|converges|goes|plot|graph|sketch|draw|curve|explain|describe|show|why|how|the|of|as|between|where|differentiate|integrate|simplify|expand|factorise|factorize|factor|evaluate|calculate|compute|find|give|tell)\b/i;

// An expression needs an operator or a function call, not just a word.
const IS_EXPRESSION = /^[A-Za-z0-9_^+\-*/(). ]+$/;

export function extractMathRequest(question, intent, classification) {
  if (!MATH_SUBJECTS.has(classification.subject)) return null;
  const original = String(question).replace(/```[\s\S]*?```/g, " ").replace(/\s+/g, " ").trim();
  const bounded = original.match(/\bfrom\s+(-?[0-9.]+)\s+to\s+(-?[0-9.]+)/i);
  const limitMatch = original.match(/\blimit\s+(?:of\s+)?(.+?)\s+as\s+([a-z])\s+(?:approaches|tends\s+to|goes\s+to|converges\s+to|->|\u2192)\s+(.+)$/i);
  if (limitMatch) {
    const expression = cleanExpression(limitMatch[1]);
    const point = limitMatch[3].trim().toLowerCase()
      .replace(/^\+?(?:infinity|inf|oo)$/, "oo")
      .replace(/^-(?:infinity|inf|oo)$/, "-oo")
      .replace(/[.,;:?]+$/, "");
    const shaped = /^[A-Za-z0-9_^+\-*/(). ]+$/.test(expression) && /[A-Za-z]/.test(expression);
    if (shaped && /^(?:-?[0-9.]+|-?oo)$/.test(point)) {
      return { operation: "limit", expression, variable: limitMatch[2].toLowerCase(), point };
    }
  }
  const verbMatch = original.match(/\b(differentiate|derivative of|integrate|integral of|antiderivative of|simplify|expand|factorise|factorize|factor|evaluate)\b/i);

  let body = cleanExpression(original)
    .replace(/\b(?:with respect to|w\.r\.t\.?)\s+[a-z]\b/gi, "")
    .replace(/\bwhere\b[\s\S]*$/i, "")
    .trim();
  if (bounded) body = body.split(/\bfrom\s+-?[0-9.]+\s+to\s+-?[0-9.]+/i)[0].trim();

  const equation = body.match(/^([A-Za-z0-9_^+\-*/(). ]{1,60}=[A-Za-z0-9_^+\-*/(). ]{1,60})$/);
  if (equation && EXPRESSION_SHAPE.test(equation[1]) && !PROSE.test(equation[1])) {
    const [left, right] = equation[1].split("=");
    const expression = `(${left}) - (${right})`;
    if (EXPRESSION_SHAPE.test(expression)) return { operation: "solve", expression, variable: "x", kind: "equation" };
  }

  if (verbMatch && IS_EXPRESSION.test(body) && !PROSE.test(body)) {
    const verb = verbMatch[1].toLowerCase();
    const operation = verb.startsWith("different") || verb.startsWith("derivative") ? "derivative"
      : verb.startsWith("integrat") || verb.startsWith("integral") || verb.startsWith("antiderivative") ? "integrate"
        : verb.startsWith("expand") ? "expand"
          : verb.startsWith("factori") || verb.startsWith("factor") ? "factor"
            : verb.startsWith("evaluate") ? "evaluate"
              : "simplify";
    if (operation === "integrate" && bounded) {
      return { operation, expression: body, variable: "x", lower: bounded[1], upper: bounded[2] };
    }
    return { operation, expression: body, variable: "x" };
  }

  // Prose that merely contains a slash or a digit ("limit of sin(x)/x as x approaches 0")
  // must not be handed to SymPy as an expression.
  if (intent === "solve" && EXPRESSION_SHAPE.test(body) && /[+\-*/^]/.test(body) && !PROSE.test(body)) {
    return { operation: "solve", expression: body, variable: "x" };
  }

  return null;
}
