# AI Teacher HTTP API

Base path: `/api/ai`. All routes require the same identity as the results module:

- Supabase session: `Authorization: Bearer <access_token>`
- Demo workspace: `x-rakini-role`, `x-rakini-user`, `x-rakini-college` (and optionally `x-rakini-name`, `x-rakini-classes`)

Errors return `{ "error": "message" }` with the matching status code (400, 401, 404, 413, 415, 422, 429, 500, 502, 503).

## GET /status

Capabilities of this deployment.

```json
{
  "provider": "none",
  "configured": false,
  "model": null,
  "agents": 12,
  "subjects": 12,
  "knowledgeEntries": 24,
  "quizItems": 22,
  "documents": 0,
  "math": { "available": true, "engine": "sympy" },
  "modes": [{ "id": "step-by-step", "label": "Step by step", "hint": "…" }],
  "levels": [{ "id": "school", "label": "School (Class 6-10)" }],
  "languages": [{ "id": "en", "label": "English" }]
}
```

## GET /agents

Agent catalogue plus the subject tree and the mode/level/language lists used by the UI.

## POST /classify

Routing preview without generating an answer.

```json
{ "question": "integrate 3x^2 from 1 to 2" }
```

```json
{
  "plan": {
    "intent": "solve",
    "subject": "mathematics",
    "subjectName": "Mathematics",
    "agent": "mathematics",
    "topic": "integration",
    "topicName": "Integration",
    "level": "school",
    "language": "en",
    "confidence": 0.95,
    "matched": true,
    "alternatives": [],
    "understanding": { "source": "keywords", "subject": "mathematics", "topic": "integration", "confidence": 0.95, "reason": null, "model": false }
  }
}
```

With a model connected the question is also read by the model, and
`understanding.source` becomes `model` with the model's own `confidence` and a short
`reason`. A model reading can move the question to another subject or topic — the
keywords only win when the model is unavailable, times out (8 s), or returns
something that does not validate against the subject/topic list.

## POST /chat

Ask a question. `stream` defaults to `true` (Server-Sent Events); send `false` for a single JSON response.

```json
{
  "question": "Solve 2x^2 - 7x + 3 = 0",
  "mode": "step-by-step",
  "agentId": "mathematics",
  "conversationId": null,
  "language": "en",
  "stream": false
}
```

`agentId` is the teacher the student picked. That teacher answers when the question
belongs to one of their subjects (or is general); an `agentId` outside the caller's
allocation answers `403 teacher_not_allowed`. When the question clearly belongs to
another subject, the router hands it to that subject's teacher and
`meta.teacherNote` explains the switch, so the wrong persona is never forced onto
the answer. With no `agentId` the router classifies the question itself.

A student's question that falls outside their allocated subjects is still answered:
`meta.access.outOfScope` is `true` and `meta.access.outsideSubject` names the
subject, so the UI can suggest asking the college to add it. Picking a teacher or
subject outright is the case that is refused, because that is a deliberate choice.

```json
{
  "answer": "### Quadratic equations\n\n…",
  "conversationId": "a3621e1c-9468-448e-8065-2b08f1093af4",
  "meta": {
    "subject": "mathematics",
    "topic": "algebra",
    "level": "school",
    "intent": "solve",
    "mode": "step-by-step",
    "confidence": 0.95,
    "verified": true,
    "provider": "openai",
    "model": "gpt-4o-mini",
    "understanding": { "source": "model", "subject": "mathematics", "topic": "algebra", "confidence": 0.94, "reason": "quadratic equation to solve", "model": true },
    "teacher": { "id": "mathematics", "name": "Mathematics Teacher" },
    "agents": [{ "id": "mathematics", "name": "Mathematics Teacher" }],
    "access": { "mode": "college", "subjects": ["mathematics", "physics", "computer-science"], "outOfScope": false, "outsideSubject": "" },
    "checks": [
      { "id": "mathematics", "status": "pass", "detail": "Symbolic engine returned [1/2, 3] (solve for x)." },
      { "id": "grounding", "status": "pass", "detail": "Answer built from the verified entry \"Quadratic equations\"." }
    ],
    "sources": [],
    "math": { "operation": "solve", "expression": "(2x^2 - 7x + 3 ) - ( 0)", "result": "[1/2, 3]", "latex": "\\left[ \\frac{1}{2}, \\  3\\right]" }
  }
}
```

Streaming responses are `text/event-stream` frames:

```
data: {"type":"token","value":"### Quadratic equations\n\n"}

data: {"type":"done","meta":{…},"conversationId":"…"}
```

A provider failure mid-stream produces `{"type":"error","error":"…"}`. When a model is configured but unreachable, the engine falls back to the verified-notes answer and says so.

## Subject access

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/access` | — | `{ access, subjects, catalog? }`; `access` carries `mode` (`college` or `independent`), `subjects`, `teachers`, `editable`, `source`, `assignedBy` |
| PUT | `/access` | `{ subjects: ["mathematics"], teachers: ["mathematics"] }` | Saves an independent student's choices; `403` for a college-managed student |

## Voice

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/voices` | — | Provider status, language coverage, the catalogue with each teacher's voice |
| POST | `/tts` | `{ text, language?, agentId? }` | `{ audio, mime, voice, provider, providerLabel, language, synthetic, spoken, attempts }`; `audio` is base64 |

Maths is rewritten before it is spoken, and every response is labelled
`synthetic: true` with the voice that produced it. `503` when no speech provider
is configured; the browser falls back to its own synthesis.

## Provider settings (administrator)

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/admin/providers` | — | Saved provider/model/base URL (never the key), the provider table, which keys are present, voice status |
| PUT | `/admin/providers` | `{ provider, model, apiKey?, baseUrl?, fallbackProvider?, fallbackModel?, fallbackBaseUrl?, temperature? }` | `{ saved, directory }` |
| POST | `/admin/providers/test` | `{ provider?, model?, apiKey?, baseUrl? }` | `{ ok, ms, model, sample }` or `{ ok: false, error, code }` |

Keys are write-only: `GET` returns `maskedKey` only, and a `PUT` or `/test` with an
empty `apiKey` reuses the stored key for that provider. `/test` probes the
endpoint with a two-message request, so it proves the key, the model name and the
network path at once.

## Subject allocation (administrator)

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/admin/allocations` | — | `{ collegeId, allocations, catalog }` |
| PUT | `/admin/allocations/:userId` | `{ subjects, teachers?, note? }` | The saved allocation |
| DELETE | `/admin/allocations/:userId` | — | `{ removed: true }`; the student becomes independent |

## Conversations

| Method | Path | Result |
| --- | --- | --- |
| GET | `/conversations` | Summaries, newest first |
| GET | `/conversations/:id` | Full thread with per-message metadata |
| DELETE | `/conversations/:id` | `{ "deleted": "<id>" }` |

## Documents

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/documents` | — | `{ documents: [{ id, title, sourceType, pages, chunks, embeddings }] }` |
| POST | `/documents` | `{ title, text }` or `{ title, pdfBase64 }` or `{ title, pages: [{ number, text }] }` | `{ document }` |
| DELETE | `/documents/:id` | — | `{ deleted: "<id>" }` |

Limits: 5 MB PDF, 400 pages, 400,000 characters. DOCX/PPTX return 415 until an extractor is added.

## Practice

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| POST | `/quiz` | `{ subject?, topic?, level?, count? }` | `{ quiz: { id, subject, questions: [{ itemId, prompt, options }] } }` |
| POST | `/quiz/:id/grade` | `{ answers: { "<itemId>": "<option>" }, overrides?: { "<itemId>": { awarded, note } } }` | `{ result: { score, total, percentage, questions: [{ …, correct, awarded, expected, explanation }] } }` |
| GET | `/quiz/:id` | — | Stored attempt with results once graded |

`overrides` is honoured only for `teacher` and `admin` roles, which is the marking-override path. Answers are never included in a quiz before grading.

## Progress and profile

| Method | Path | Result |
| --- | --- | --- |
| GET | `/progress` | `{ subjects: [{ subject, answered, correct, accuracy, topics: [...] }], weakTopics, strongTopics, entries }` |
| GET | `/profile` | `{ profile, progress }` |
| PUT | `/profile` | `{ profile }` after saving `{ level, language, goals }` |

Weak topics are topics below 60% accuracy, strong topics at 80% or above. Both are fed back into the teacher prompt so explanations concentrate where the student is weakest.

## GET /health

Public probe for load balancers and container health checks; it needs no session:
`{ "ok": true, "provider": "offline-notes", "math": "sympy" }`. Every other route
under `/api/ai` requires identity.

## Phase 2 endpoints

All routes below need the same identity as the rest of `/api/ai`.

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/tools` | — | Catalogue of maths operations, units and code languages |
| POST | `/verify` | `{ kind: "math" \| "units" \| "code" \| "advanced", … }` | `{ kind, result, check }`, where `check` is `{ status: "pass" \| "warn" \| "fail", detail }` |
| POST | `/diagram` | `{ kind: "plot", expressions: ["x^2"], from?, to?, title? }` or `{ kind: "flow", steps }` or `{ kind: "concept", center, branches }` | `{ diagram: { ok, kind, svg, meta } }` |
| POST | `/speech` | `{ audioBase64, mimeType?, language? }` | `{ text, provider }`, `503` when no transcription provider is configured |
| GET | `/security/matrix` | — | `{ role, capabilities, matrix }` |
| GET | `/audit?limit=100` | — | `{ entries }`, administrators only |
| GET | `/privacy/export` | — | The caller's profile, conversations, documents, progress, quizzes and audit rows |
| POST | `/privacy/delete` | `{ confirmation: "DELETE" }` | `{ deletedAt, removed }` |

`/verify` is the one entry point for every check. Each verifier reports `ok` (it ran)
and, where it can, `verified` (the result was cross-checked); `check` applies the
same policy as the answer panel, so a mismatch the caller asked about is a `fail`,
something that merely could not be checked is a `warn`.

| Kind | Body beyond `kind` | Result fields |
| --- | --- | --- |
| `math` | `{ operation, expression, variable?, lower?, upper? }` | `result`, `latex`, `steps` |
| `units` | `{ left, right }`, or `{ convert: { value, from, to } }` | `consistent`, `left`/`right` with `readable`, `base` (SI form) and `terms`; conversion returns `result` and `factor` |
| `code` | `{ language, code, stdin?, expectedOutput?, expectedExitCode?, matchMode?, tolerance? }` | `matched`, `stdout`, `stderr`, `exitCode`; `matchMode` is `exact` (default), `numeric` or `contains`, and `expectedOutput` may be a list of acceptable outputs |
| `advanced` | `{ operation: "system", equations, variables }` | `solutions`, `consistent`, `indeterminate`, `maxResidual`, `verified` |
| `advanced` | `{ operation: "matrix", matrix, action, vector? }` | `result`, `verified`; `action` is `determinant`, `inverse`, `transpose`, `rank`, `trace` or `solve` (with `vector`); a singular matrix returns `reason: "singular_matrix"` |
| `advanced` | `{ operation: "eigen", matrix }` | `eigenvalues`, `spectrum`, `maxResidual`, `verified` |
| `advanced` | `{ operation: "stats", values }` | `stats` with `count`, `sum`, `min`, `max`, `range`, `mean`, `median`, `mode`, `q1`, `q3`, `iqr`, population and sample variance and standard deviation |
| `advanced` | `{ operation: "series", expression, variable?, point?, order? }` | `result`, `terms` with each `coefficient` and its `derivativeForm`, `verified` |
| `advanced` | `{ operation: "sample", expression, from, to, points? }` | `points` as `[x, y]` pairs for plotting |

Authorisation is a capability matrix (`server/ai/security.js`), not a per-route role
test: `GET /security/matrix` returns the caller's capabilities and the full matrix.
Every authenticated call also passes the per-user quota (`AI_USER_RATE_LIMIT`, default
240 per hour, `429` with an hourly-limit message when exhausted); the counter is per
college and user, so one student cannot spend a classmate's budget. Deletion needs the
literal `DELETE` and answers `400` otherwise; both export and delete write a redacted
audit entry (emails, phone numbers and long digit runs are masked) that administrators
read through `/audit`.

### Teacher tools (teacher and admin only)

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| POST | `/teacher/lesson-plan` | `{ subject, topic, minutes?, level?, objectives? }` | `{ plan }` |
| GET | `/teacher/lesson-plans` | — | `{ plans }` |
| DELETE | `/teacher/lesson-plans/:id` | — | `{ removed }` |
| POST | `/teacher/question-paper` | `{ subject, topics?, count?, difficulty? }` | `{ paper }` with answer key and mark totals |
| GET | `/teacher/question-papers` | — | `{ papers }` |
| POST | `/teacher/assignments` | `{ subject, topic, dueDate?, tasks? }` | `{ assignment }` |
| GET | `/teacher/assignments` | — | `{ assignments }` |
| POST | `/teacher/evaluate` | `{ paperId, responses: { "<question number>": "<answer>" } }` | `{ evaluation }` |
| GET | `/teacher/evaluations` | — | `{ evaluations }` |
| GET | `/teacher/report?days=30&studentIds=a,b` | — | `{ report }` with per-student accuracy and next actions |

Students receive `403` on every teacher route. `count` on a question paper sets the
number of multiple-choice questions; short and long answers are added from the topics
the paper covers, so the total can be higher than `count`.

### Profile fields

`PUT /profile` accepts `level`, `language`, `goals`, `age`, `grade`, `curriculum`,
`subjects`, `weakTopics`, `strongTopics`, `accommodations` and `examDate`. Unknown
accommodation ids are dropped and out-of-range ages are ignored rather than stored.
