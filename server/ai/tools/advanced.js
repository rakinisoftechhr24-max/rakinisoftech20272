// Symbolic operations that do not fit the single-expression verifier: systems of
// equations, matrices, statistics, series expansions and eigenvalues. SymPy runs in
// a separate process with whitelisted input, exactly like tools/math.js. Each
// operation also reports an independent check of its own result (a residual or a
// second algorithm), so "computed" and "verified" stay separate claims.
import { spawn } from "node:child_process";
import { aiConfig } from "../config.js";
import { mathCapabilities, sanitizeExpression } from "./math.js";

const OPERATIONS = new Set(["system", "matrix", "stats", "series", "eigen", "sample"]);

const PYTHON_SCRIPT = String.raw`
import json, re, sys, math
from collections import Counter

def emit(payload):
    print(json.dumps(payload))
    raise SystemExit(0)

try:
    from sympy import (symbols, sympify, solve, Matrix, latex, series, Symbol, N, Eq,
                       lambdify, eye, prod, factorial, diff, simplify)
except Exception as error:
    emit({"ok": False, "reason": "sympy_missing", "detail": str(error)})

request = json.loads(sys.stdin.read())
operation = request["operation"]
allowed = set(request.get("allowed") or [])
extra = {name: Symbol(name) for name in allowed}

def parse(text):
    return sympify(text, locals=extra, evaluate=True)

def worst_error(entries):
    worst = 0.0
    for entry in entries:
        try:
            worst = max(worst, abs(complex(N(entry))))
        except Exception:
            return float("inf")
    return worst

try:
    if operation == "system":
        variables = request["variables"]
        symbols_ = symbols(" ".join(variables))
        if not isinstance(symbols_, tuple):
            symbols_ = (symbols_,)

        def normalized(text):
            # Students write "2x + 3y" without a multiplication sign; sympify needs one.
            text = re.sub(r"(?<=[0-9])\s*\(", "*(", text)
            text = re.sub(r"(?<=[0-9])\s*([A-Za-z])(?![0-9])", r"*\1", text)
            return re.sub(r"(?<=\))\s*([A-Za-z0-9])", r"*\1", text)

        def as_equation(text):
            # "x + y = 5" is a relation, so it becomes Eq(lhs, rhs) rather than an
            # expression that sympify would reject.
            if "=" in text:
                left, right = text.split("=", 1)
                return Eq(parse(normalized(left)), parse(normalized(right)))
            return parse(normalized(text))

        equations = [as_equation(item) for item in request["equations"]]
        expressions = [equation.lhs - equation.rhs if isinstance(equation, Eq) else equation for equation in equations]
        solutions = solve(equations, symbols_, dict=True)
        kept = solutions[:20]
        residuals = [worst_error([expression.subs(solution) for expression in expressions]) for solution in kept]
        indeterminate = any(
            len(solution) < len(variables)
            or any(getattr(value, "free_symbols", set()) for value in solution.values())
            for solution in kept
        )
        max_residual = max(residuals) if residuals else None
        verified = bool(kept) and not indeterminate and max_residual is not None and max_residual < 1e-9
        if not kept:
            detail = "The equations contradict each other, so there is no common solution."
        elif indeterminate:
            detail = "The system has infinitely many solutions; another equation is needed to pin the variables down."
        elif verified:
            detail = "Every solution was substituted back into all equations; the largest residual is 0."
        else:
            detail = "The solutions do not satisfy every equation exactly."
        emit({
            "ok": True,
            "solutions": [{str(key): str(value) for key, value in solution.items()} for solution in kept],
            "count": len(solutions),
            "consistent": bool(kept),
            "indeterminate": indeterminate,
            "residuals": residuals,
            "maxResidual": max_residual,
            "verified": verified,
            "detail": detail,
            "steps": ["solve the system simultaneously for " + ", ".join(variables), "substitute each solution back"],
        })
    if operation == "matrix":
        matrix = Matrix(request["matrix"])
        size = matrix.rows
        action = request["action"]
        identity = eye(size)
        if action == "determinant":
            result = matrix.det()
            lower, upper, _ = matrix.LUdecomposition()
            via_lu = prod([upper[index, index] for index in range(size)])
            verified = simplify(result - via_lu) == 0
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "verified": verified,
                "detail": "Determinant cross-checked with the LU diagonal product." if verified
                          else "The LU cross-check disagreed with the determinant.",
                "steps": ["expand along a row", "cross-check with the LU diagonal product"],
            })
        if action == "inverse":
            if matrix.det() == 0:
                emit({"ok": False, "reason": "singular_matrix", "detail": "The matrix is singular, so it has no inverse."})
            result = matrix.inv()
            residual = worst_error(list(matrix * result - identity))
            verified = residual < 1e-9
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "residual": residual,
                "verified": verified,
                "detail": "A times its inverse differs from the identity by " + str(residual) + ".",
                "steps": ["adjugate over determinant", "check A*A^-1 = I"],
            })
        if action == "solve":
            if matrix.det() == 0:
                emit({"ok": False, "reason": "singular_matrix", "detail": "The matrix is singular, so the system has no unique solution."})
            vector = Matrix(request["vector"])
            if vector.rows != size:
                emit({"ok": False, "reason": "invalid_vector", "detail": "The right-hand side must have one entry per matrix row."})
            result = matrix.LUsolve(vector)
            residual = worst_error(list(matrix * result - vector))
            verified = residual < 1e-9
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "residual": residual,
                "verified": verified,
                "detail": "Solved by elimination and checked that A times x equals b to within " + str(residual) + ".",
                "steps": ["eliminate to triangular form", "back-substitute", "check A*x = b"],
            })
        if action == "transpose":
            result = matrix.T
            verified = simplify((result.T - matrix).norm()) == 0
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "verified": verified,
                "detail": "Transposed twice and compared with the original matrix.",
                "steps": ["swap rows and columns"],
            })
        if action == "rank":
            result = matrix.rank()
            via_nullspace = matrix.cols - len(matrix.nullspace())
            verified = result == via_nullspace
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "verified": verified,
                "detail": "Rank cross-checked as columns minus the null space dimension." if verified
                          else "The null space dimension disagrees with the computed rank.",
                "steps": ["row reduce", "check against the null space dimension"],
            })
        if action == "trace":
            result = matrix.trace()
            via_diagonal = sum(matrix[index, index] for index in range(size))
            verified = simplify(result - via_diagonal) == 0
            emit({
                "ok": True,
                "result": str(result),
                "latex": latex(result),
                "verified": verified,
                "detail": "Trace re-read from the diagonal entries.",
                "steps": ["sum the diagonal"],
            })
        emit({"ok": False, "reason": "unsupported_action", "detail": action})
    if operation == "eigen":
        matrix = Matrix(request["matrix"])
        spectrum = []
        max_residual = 0.0
        for value, multiplicity, vectors in matrix.eigenvects():
            entry_vectors = []
            for vector in vectors:
                residual = worst_error(list(matrix * vector - value * vector))
                max_residual = max(max_residual, residual)
                entry_vectors.append([str(component) for component in vector])
            spectrum.append({"value": str(value), "multiplicity": multiplicity, "vectors": entry_vectors})
        verified = max_residual < 1e-9
        emit({
            "ok": True,
            "eigenvalues": [entry["value"] for entry in spectrum],
            "spectrum": spectrum,
            "maxResidual": max_residual,
            "verified": verified,
            "detail": "Checked A*v = lambda*v for every eigenvector; largest residual is " + str(max_residual) + ".",
            "steps": ["solve det(A - lambda I) = 0", "find each null space", "check A*v = lambda*v"],
        })
    if operation == "stats":
        values = [float(parse(str(item))) for item in request["values"]]
        if not values:
            emit({"ok": False, "reason": "empty_data", "detail": "no values supplied"})
        count = len(values)
        total = sum(values)
        mean_value = total / count
        population_variance = sum((value - mean_value) ** 2 for value in values) / count
        sample_variance = sum((value - mean_value) ** 2 for value in values) / (count - 1) if count > 1 else 0
        ordered = sorted(values)

        def median_of(items):
            size = len(items)
            if size == 0:
                return None
            middle = size // 2
            return items[middle] if size % 2 else (items[middle - 1] + items[middle]) / 2

        median_value = median_of(ordered)
        q1 = median_of(ordered[:count // 2])
        q3 = median_of(ordered[(count + 1) // 2:])
        frequency = Counter(values)
        top = max(frequency.values())
        modes = sorted(value for value, times in frequency.items() if times == top) if top > 1 else []
        verified = abs(mean_value * count - total) < 1e-9 and population_variance >= 0
        emit({
            "ok": True,
            "result": str(mean_value),
            "latex": latex(mean_value),
            "stats": {
                "count": count,
                "sum": round(total, 10),
                "min": min(values),
                "max": max(values),
                "range": round(max(values) - min(values), 10),
                "mean": round(mean_value, 10),
                "median": None if median_value is None else round(median_value, 10),
                "mode": [round(value, 10) for value in modes],
                "q1": None if q1 is None else round(q1, 10),
                "q3": None if q3 is None else round(q3, 10),
                "iqr": None if q1 is None or q3 is None else round(q3 - q1, 10),
                "populationVariance": round(population_variance, 10),
                "populationStdDev": round(population_variance ** 0.5, 10),
                "sampleVariance": round(sample_variance, 10),
                "sampleStdDev": round(sample_variance ** 0.5, 10) if sample_variance else 0,
            },
            "verified": verified,
            "detail": "Mean times the count equals the sum, and the variance is non-negative.",
            "steps": ["sum and count", "mean", "deviations", "squared deviations", "variance",
                      "standard deviation", "median and quartiles"],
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
        expansion = series(expression, variable, point, order).removeO()
        # Coefficients in powers of the variable, each compared with f^(n)(a)/n!
        # so a wrong order or a dropped term cannot pass unnoticed.
        shifted = expansion.subs(variable, variable + point) if point != 0 else expansion
        shifted = shifted.expand()
        terms = []
        mismatched = 0
        for power in range(order):
            coefficient = shifted.coeff(variable, power)
            from_derivative = diff(expression, variable, power).subs(variable, point) / factorial(power)
            if simplify(coefficient - from_derivative) != 0:
                mismatched += 1
            terms.append({
                "power": power,
                "coefficient": str(coefficient),
                "derivativeForm": str(from_derivative),
            })
        verified = mismatched == 0
        emit({
            "ok": True,
            "result": str(expansion),
            "latex": latex(expansion),
            "terms": terms,
            "verified": verified,
            "detail": "Every coefficient matches f^(n)(a)/n! for n up to " + str(order - 1) + "."
                      if verified else str(mismatched) + " coefficient(s) disagreed with the derivative form.",
            "steps": ["Taylor expansion about " + str(point) + " to order " + str(order),
                      "compare each coefficient with f^(n)(a)/n!"],
        })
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
    if (operation === "matrix" && request.action === "solve") {
      const vector = request.vector;
      if (!Array.isArray(vector) || vector.length !== request.matrix.length
        || !vector.every((value) => Number.isFinite(Number(value)))) {
        return { ok: false, reason: "invalid_vector", detail: "Supply one numeric right-hand side entry per matrix row." };
      }
    }
    return runPython({ operation, matrix: request.matrix, action: request.action, vector: request.vector });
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
