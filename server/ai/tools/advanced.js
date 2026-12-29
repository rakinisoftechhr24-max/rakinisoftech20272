// Symbolic operations that do not fit the single-expression verifier: systems of
// equations, matrices, statistics, series expansions and eigenvalues. SymPy runs in
// a separate process with whitelisted input, exactly like tools/math.js.
import { spawn } from "node:child_process";
import { aiConfig } from "../config.js";
import { mathCapabilities, sanitizeExpression } from "./math.js";

const OPERATIONS = new Set(["system", "matrix", "stats", "series", "eigen", "sample"]);

const PYTHON_SCRIPT = String.raw`
import json, sys, math

def emit(payload):
    print(json.dumps(payload))
    raise SystemExit(0)

try:
    from sympy import (symbols, sympify, solve, Matrix, latex, series, Symbol, N, Eq, lambdify)
except Exception as error:
    emit({"ok": False, "reason": "sympy_missing", "detail": str(error)})

request = json.loads(sys.stdin.read())
operation = request["operation"]
allowed = set(request.get("allowed") or [])
extra = {name: Symbol(name) for name in allowed}

def parse(text):
    return sympify(text, locals=extra, evaluate=True)

try:
    if operation == "system":
        variables = request["variables"]
        symbols_ = symbols(" ".join(variables))
        if not isinstance(symbols_, tuple):
            symbols_ = (symbols_,)

        def as_equation(text):
            # "x + y = 5" is a relation, so it becomes Eq(lhs, rhs) rather than an
            # expression that sympify would reject.
            if "=" in text:
                left, right = text.split("=", 1)
                return Eq(parse(left), parse(right))
            return parse(text)

        equations = [as_equation(item) for item in request["equations"]]
        solutions = solve(equations, symbols_, dict=True)
        emit({
            "ok": True,
            "solutions": [{str(key): str(value) for key, value in solution.items()} for solution in solutions],
            "count": len(solutions),
            "steps": ["solve the system simultaneously for " + ", ".join(variables)],
        })
    if operation == "matrix":
        matrix = Matrix(request["matrix"])
        action = request["action"]
        if action == "determinant":
            result = matrix.det()
        elif action == "inverse":
            result = matrix.inv()
        elif action == "transpose":
            result = matrix.T
        elif action == "rank":
            result = matrix.rank()
        elif action == "trace":
            result = matrix.trace()
        else:
            emit({"ok": False, "reason": "unsupported_action", "detail": action})
        emit({"ok": True, "result": str(result), "latex": latex(result), "steps": [action + " of the given matrix"]})
    if operation == "eigen":
        matrix = Matrix(request["matrix"])
        spectrum = []
        for value, multiplicity, vectors in matrix.eigenvects():
            spectrum.append({
                "value": str(value),
                "multiplicity": multiplicity,
                "vectors": [[str(component) for component in vector] for vector in vectors],
            })
        emit({
            "ok": True,
            "eigenvalues": [entry["value"] for entry in spectrum],
            "spectrum": spectrum,
            "steps": ["solve det(A - lambda I) = 0, then find each null space"],
        })
    if operation == "stats":
        values = [float(parse(str(item))) for item in request["values"]]
        if not values:
            emit({"ok": False, "reason": "empty_data", "detail": "no values supplied"})
        count = len(values)
        mean_value = sum(values) / count
        population_variance = sum((value - mean_value) ** 2 for value in values) / count
        sample_variance = sum((value - mean_value) ** 2 for value in values) / (count - 1) if count > 1 else 0
        ordered = sorted(values)
        middle = count // 2
        median_value = ordered[middle] if count % 2 else (ordered[middle - 1] + ordered[middle]) / 2
        emit({
            "ok": True,
            "result": str(mean_value),
            "latex": latex(mean_value),
            "stats": {
                "count": count,
                "mean": round(mean_value, 10),
                "median": round(median_value, 10),
                "populationVariance": round(population_variance, 10),
                "populationStdDev": round(population_variance ** 0.5, 10),
                "sampleVariance": round(sample_variance, 10),
                "sampleStdDev": round(sample_variance ** 0.5, 10) if sample_variance else 0,
            },
            "steps": ["mean", "deviations", "squared deviations", "variance", "standard deviation"],
        })
    if operation == "sample":
        expression = parse(request["expression"])
        variable = Symbol(request.get("variable") or "x")
        start = float(request.get("from") if request.get("from") is not None else -10)
        stop = float(request.get("to") if request.get("to") is not None else 10)
        count = max(2, min(int(request.get("points") or 120), 400))
        step = (stop - start) / (count - 1)
        function = lambdify(variable, expression, "math")
        points = []
        for index in range(count):
            x = start + step * index
            try:
                y = function(x)
            except Exception:
                continue
            if isinstance(y, complex) or math.isnan(y) or math.isinf(y):
                continue
            points.append([round(x, 6), round(y, 6)])
        emit({"ok": True, "points": points, "expression": str(expression), "latex": latex(expression),
              "domain": [start, stop], "steps": ["sample the expression across the requested domain"]})
    if operation == "series":
        expression = parse(request["expression"])
        variable = Symbol(request.get("variable") or "x")
        point = parse(str(request.get("point") or "0"))
        order = int(request.get("order") or 5)
        result = series(expression, variable, point, order).removeO()
        emit({"ok": True, "result": str(result), "latex": latex(result), "steps": ["Taylor expansion about " + str(point) + " to order " + str(order)]})
    emit({"ok": False, "reason": "unsupported_operation", "detail": operation})
except Exception as error:
    emit({"ok": False, "reason": "computation_error", "detail": str(error)[:300]})
`;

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

function validMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length === 0 || matrix.length > 6) return false;
  return matrix.every((row) => Array.isArray(row)
    && row.length === matrix.length
    && row.every((value) => Number.isFinite(Number(value))));
}

export async function runAdvanced(request) {
  const operation = String(request.operation || "").trim();
  if (!OPERATIONS.has(operation)) {
    return { ok: false, reason: "unsupported_operation", detail: `Use one of: ${[...OPERATIONS].join(", ")}` };
  }
  const capability = await mathCapabilities();
  if (!capability.available) return { ok: false, reason: "math_engine_unavailable", detail: capability.detail };

  if (operation === "system") {
    const equations = Array.isArray(request.equations) ? request.equations : [];
    const variables = Array.isArray(request.variables) ? request.variables : [];
    if (equations.length === 0 || equations.length > 6) return { ok: false, reason: "invalid_system", detail: "Supply one to six equations." };
    if (!variables.length || variables.length > 6 || !variables.every((name) => /^[a-z]$/.test(String(name)))) {
      return { ok: false, reason: "invalid_variables", detail: "Variables must be single lowercase letters." };
    }
    for (const equation of equations) {
      const check = sanitizeExpression(String(equation));
      if (!check.ok) return { ok: false, reason: "invalid_expression", detail: check.reason };
    }
    return runPython({
      operation,
      equations: equations.map((equation) => String(equation)),
      variables: variables.map(String),
      allowed: variables.map(String),
    });
  }

  if (operation === "matrix" || operation === "eigen") {
    if (!validMatrix(request.matrix)) {
      return { ok: false, reason: "invalid_matrix", detail: "Supply a square numeric matrix of up to 6 rows." };
    }
    return runPython({ operation, matrix: request.matrix, action: request.action });
  }

  if (operation === "stats") {
    const values = Array.isArray(request.values) ? request.values : [];
    if (values.length === 0 || values.length > 500 || !values.every((value) => Number.isFinite(Number(value)))) {
      return { ok: false, reason: "invalid_data", detail: "Supply up to 500 numeric values." };
    }
    return runPython({ operation, values: values.map(Number) });
  }

  const expression = sanitizeExpression(String(request.expression || ""));
  if (!expression.ok) return { ok: false, reason: "invalid_expression", detail: expression.reason };
  if (operation === "sample") {
    const from = Number(request.from ?? -10);
    const to = Number(request.to ?? 10);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || Math.abs(to - from) > 10000) {
      return { ok: false, reason: "invalid_domain", detail: "Give a numeric domain with from < to." };
    }
    return runPython({
      operation,
      expression: expression.text.replace(/\^/g, "**"),
      variable: /^[a-z]$/.test(String(request.variable || "x")) ? request.variable : "x",
      from,
      to,
      points: Math.max(2, Math.min(Number(request.points) || 120, 400)),
    });
  }
  return runPython({
    operation,
    expression: expression.text.replace(/\^/g, "**"),
    variable: /^[a-z]$/.test(String(request.variable || "x")) ? request.variable : "x",
    point: String(request.point ?? "0"),
    order: Math.max(1, Math.min(Number(request.order) || 5, 12)),
  });
}

export const ADVANCED_OPERATIONS = [...OPERATIONS];
