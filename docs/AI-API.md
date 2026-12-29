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
    "alternatives": []
  }
}
```

## POST /chat

Ask a question. `stream` defaults to `true` (Server-Sent Events); send `false` for a single JSON response.

```json
{
  "question": "Solve 2x^2 - 7x + 3 = 0",
  "mode": "step-by-step",
  "conversationId": null,
  "language": "en",
  "stream": false
}
```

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
    "provider": "verified-notes",
    "agents": [{ "id": "mathematics", "name": "Mathematics Teacher" }],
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
