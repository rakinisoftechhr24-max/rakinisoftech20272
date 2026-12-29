# Rakini AI — Universal AI Teacher and Personal Tutor

Rakini AI is the teaching layer of the Rakini platform. One assistant becomes the
right specialist for each question, shows its working, cites what it used, and
says plainly when it cannot verify something.

This document describes what is implemented in this repository. Anything that is
planned rather than built is marked **planned**.

## 1. Product position

| Item | Value |
| --- | --- |
| Vision | One AI teacher that becomes multiple expert subject teachers |
| Company | Rakini Softech Pvt. Ltd. |
| Surfaces | Web (this repository), Android and iOS (**planned**: the HTTP API is the shared contract) |
| Modes | 10 teaching modes: simple, detailed, step-by-step, beginner, intermediate, advanced, professional, research, exam, interactive |
| Levels | School (6–10), senior school (11–12), undergraduate, postgraduate, professional |
| Languages | English, Marathi, Hindi, Sanskrit, French, German, Spanish, Arabic, Chinese, Japanese (interface and routing in place; full translation needs a configured model) |

## 2. Architecture

```mermaid
flowchart TD
  U[Student or teacher] -->|question| W[Web workspace<br/>src/AITutor.jsx]
  W -->|POST /api/ai/chat| R[AI routes<br/>server/aiRoutes.js]
  R --> I[Identity<br/>resolveResultIdentity]
  R --> E[Teaching engine<br/>server/ai/engine.js]
  E --> C[Classifier<br/>subject, topic, level, intent, language]
  C --> A[Agent router<br/>primary + collaborating teachers]
  E --> K[Verified knowledge pack<br/>24 curated entries with real sources]
  E --> D[Retrieval<br/>BM25 + hashed embeddings over the student's documents]
  E --> M[Symbolic tools<br/>SymPy: solve, differentiate, integrate, verify]
  E --> P[Model provider<br/>OpenAI-compatible, optional]
  E --> V[Verification<br/>maths, citations, grounding, confidence]
  V --> R
  R --> S[JSON store<br/>server/data/ai/store.json]
  R -->|SSE tokens + metadata| W
```

### Layers

| Layer | File | Responsibility |
| --- | --- | --- |
| Configuration | `server/ai/config.js` | Provider, model, limits, rate limit; no secrets in code |
| Providers | `server/ai/providers.js` | Chat completions, streaming, embeddings against any OpenAI-compatible endpoint |
| Taxonomy | `server/ai/taxonomy.js` | 12 subjects, 100+ topics, keyword vocabulary, levels, modes, languages |
| Agents | `server/ai/agents.js` | 12 specialist teacher agents with pedagogy and honesty rules |
| Classifier | `server/ai/classifier.js` | Subject, topic, intent, level and language detection with stemming and shape heuristics |
| Router | `server/ai/router.js` | Chooses the answering agent, adds collaborators when a question spans subjects |
| Knowledge | `server/ai/knowledge.js` | Curated, source-named teaching entries used as grounding |
| Retrieval | `server/ai/rag.js` | Chunking, local hashed embeddings, BM25 hybrid search, page citations |
| PDF | `server/ai/pdf.js` | Page-by-page text extraction with pdfjs |
| Tools | `server/ai/tools/math.js` | SymPy bridge with expression whitelisting and timeouts |
| Engine | `server/ai/engine.js` | Planning, prompt assembly, offline composition, streaming, fallback |
| Verification | `server/ai/verify.js` | Independent checks that run on every answer |
| Practice | `server/ai/quizBank.js` | 22 curated items with exact marking |
| Store | `server/ai/store.js` | Atomic JSON persistence (documents, conversations, quizzes, progress, profiles) |
| HTTP | `server/aiRoutes.js` | 16 endpoints, identity scoping, SSE streaming |

## 3. The sixteen teacher agents

| Agent | Covers |
| --- | --- |
| Mathematics Teacher | Arithmetic, algebra, calculus, trigonometry, linear algebra, probability, statistics, geometry, number theory, discrete maths, differential equations |
| Physics Teacher | Mechanics, thermodynamics, electromagnetism, optics, waves, quantum, relativity, fluids, electronics |
| Chemistry Teacher | Physical, organic, inorganic, analytical and biological chemistry |
| Biology Teacher | Cell biology, genetics, molecular biology, physiology, ecology, evolution, biotechnology |
| Computer Science Teacher | Data structures, algorithms, complexity, OS, networks, databases, ML/AI, architecture, security |
| Programming Teacher | Python, Java, C/C++, C#, JavaScript/TypeScript, Rust, Go, PHP, Kotlin, Swift, Dart, R, SQL, Julia, MATLAB, Scilab, Fortran |
| Engineering Teacher | Computer, mechanical, civil, electrical, electronics, robotics, mechatronics, automobile, aerospace, industrial, instrumentation |
| Language Teacher | Grammar, translation, writing, vocabulary, pronunciation across ten languages |
| Commerce Teacher | Accountancy, micro/macroeconomics, finance, business, marketing, taxation |
| Humanities Teacher | History, geography, polity, sociology, psychology, philosophy, civics |
| Research Teacher | Methodology, literature review, statistics, scientific writing, citation, LaTeX |
| Study Coach | Study plans, revision technique, focus, exam strategy |

Four subjects also have a second teacher with a different method, so a student can pick
the voice that suits the task: Mathematics Exam Coach (marks schemes, timed practice),
Physics Lab Tutor (experiments and uncertainty), Code Mentor (debugging and review)
and Conversation Partner (spoken practice and correction).

Routing is deterministic and testable: keyword vocabulary, light stemming, a
grade-word guard (`class 10` is not an object-oriented class), chemical-formula
detection, and a maths-shape fallback for bare equations. A second agent joins
when its subject scores at least 55% of the strongest alternative.

## 4. How an answer is produced

```mermaid
sequenceDiagram
  participant S as Student
  participant API as /api/ai/chat
  participant E as Engine
  participant T as Tools
  participant V as Verifier
  S->>API: question + mode
  API->>E: planAnswer()
  E->>E: classify → route → knowledge → retrieval
  E->>T: runMath() when the question is symbolic
  T-->>E: result + LaTeX + steps
  alt model configured
    E->>E: grounded prompt (agent rules + evidence + tool result)
    E-->>API: token stream
  else verified-notes mode
    E->>E: compose from knowledge entry, tool result, retrieved pages
    E-->>API: token stream
  end
  API->>V: verifyResponse(answer, plan)
  V-->>API: checks + confidence + verified flag
  API-->>S: SSE tokens, then metadata (routing, checks, sources, maths)
```

### Grounding rules given to every agent

1. Teach the idea, show the reasoning, then state the result.
2. Match the requested mode and the student's level.
3. Cite supplied material as `[source: title, page N]`.
4. Never invent citations, statistics, titles, links or findings.
5. Write mathematics in LaTeX between `$...$` and `$$...$$`.
6. Close with one knowledge-check question unless the mode is `simple`.

Reference material is delivered to the model as data, explicitly not as
instructions, which is the prompt-injection boundary.

### Verification layer

Every answer is checked independently of the model:

| Check | Passes when |
| --- | --- |
| `mathematics` | SymPy recomputed the result, or reports why it could not |
| `citations` | Every `[source: …]` resolves to a supplied document or knowledge source |
| `grounding` | A verified entry or retrieved passage supported the answer |

Confidence starts from routing confidence and moves with evidence: +0.12 for a
verified entry, +0.08 for retrieved passages, +0.12 for a symbolic result, −0.25
per failed check. An answer that fails is still returned, but it is labelled
`Unverified` and carries a warning, never a false assurance.

## 5. Knowledge and retrieval

- **Verified pack**: 24 entries across all 12 subjects, each with definitions,
  formulas, method, a worked example, common mistakes, self-checks and a real
  textbook source (NCERT, OpenStax, CLRS, Hibbeler, Mankiw, APA manual and so on).
- **Documents**: PDF (page-accurate), plain text, Markdown and CSV. Text is
  chunked at ~900 characters on sentence boundaries with overlap, then indexed
  with BM25 terms plus a 256-dimension hashed bag-of-words vector. When a model
  is configured, provider embeddings replace the local vectors.
- **Hybrid score**: `0.55 × normalised BM25 + 0.45 × cosine`. Passages below 0.15
  are discarded, so an unrelated chapter is never quoted as a source.

## 6. Data model

Runtime state lives in `server/data/ai/store.json` (git-ignored):

```
{ conversations: [...], documents: [...], profiles: {...}, progress: [...], quizzes: [...] }
```

Every record carries `collegeId` and `userId`, and every read filters on both, so
one student cannot see another student's documents, chats, quizzes or progress.
`docs/DATABASE.sql` holds the equivalent production schema for MySQL with the
indexes and foreign keys needed once the JSON store is replaced.

## 7. Security

- Identity comes from `resolveResultIdentity`: Supabase bearer tokens when
  configured, otherwise the demo persona headers. Every `/api/ai` route is
  authenticated; anonymous calls return 401 (covered by tests).
- The model key is read from the environment only. Nothing is logged with it and
  no endpoint returns it.
- SymPy expressions are whitelisted by character set and identifier list, run in a
  separate process with a timeout, and can never import modules (`__import__` is
  rejected before execution — covered by tests).
- Document text is quoted as data. Answers are checked for unresolved citations.
- Uploads are capped: 5 MB PDF, 400 pages, 400,000 characters of text.
- Rate limiting: 600 AI requests per minute per IP (configurable).

## 8. Deployment

- `Dockerfile` — two-stage build; the runtime image installs `python3-sympy` so the
  verifier works in production.
- `docker-compose.yml` + `deploy/nginx.conf` — API on 8787, static build on 12000,
  SSE buffering disabled at the proxy.
- `deploy/k8s.yaml` — two replicas, readiness probe on `/api/health`, secrets from
  `rakini-secrets`, a persistent volume for `server/data`.

Horizontal scaling requires moving the JSON store to the SQL schema in
`docs/DATABASE.sql`; the HTTP contract does not change.

## 9. Mobile

Android and iOS are **planned**. The web client already consumes a
transport-neutral contract: JSON endpoints plus an SSE stream, with identity in a
bearer token. A Flutter or React Native client needs the same four calls —
`/status`, `/chat`, `/documents`, `/quiz` — and can render LaTeX with KaTeX on
WebView or `flutter_math_fork` natively.

## 10. Roadmap

| Phase | Scope |
| --- | --- |
| Now | Web workspace, 16 agents, verified notes, SymPy verification, document RAG with citations, practice and progress |
| Next | MySQL/Postgres store, teacher review queue, class-shared knowledge bases, voice input and read-aloud, Android/iOS clients |
| Later | Adaptive curriculum planning, handwriting maths input, offline packs for low-connectivity schools, institutional analytics |

## 11. Tests

`npm run test:ai` covers routing for 12 subjects, symbolic solving, grounded
citation, honesty on unknown questions, prompt-injection resistance, quiz marking,
progress derivation, access control, conversation storage, SSE streaming and the
browser workspace. It runs inside `npm run test:all` alongside the results, exams
and platform suites.

## 12. Phase 2 additions

### Adaptive teaching (`server/ai/adaptive.js`)

`adaptPlan({ classification, profile, attempts, mode })` is pure and deterministic. It
returns a plan with `depth` (`guided`, `standard`, `exam`, `brief`), `pacing` (`slow`,
`normal`, `fast`), `vocabulary` (`plain`, `standard`, `technical`), a list of reasons,
and the recent accuracy for the routed topic when the student has attempts. Inputs:

- profile level, age (mapped through `levelFromAge`), grade, curriculum, exam date;
- `weakTopics` / `strongTopics` chosen by the student;
- recent attempts from the progress log (below 60% is weak, at or above 80% strong);
- accessibility accommodations (`dyslexia`, `adhd`, `esl`, `low_vision`), each of which
  contributes a wording rule to the prompt.

The engine adds the adaptation to the system prompt and reports it as
`meta.adaptation`, so a teacher can see why an answer was long, short or exam-shaped.

### Verification (`server/ai/tools/advanced.js`, `units.js`, `code.js`)

| Tool | What it computes | How it checks itself |
| --- | --- | --- |
| `advanced.system` | every variable of a linear or polynomial system, one to six equations, implicit products such as `2x` accepted | each solution is substituted back into every equation; the largest residual, `maxResidual`, must be 0. A contradictory system reports `consistent: false`, a single equation reports `indeterminate: true` |
| `advanced.matrix` | determinant, inverse, transpose, rank, trace, and `solve` for `A·x = b` with a `vector` | determinant against the LU diagonal product, inverse against `A·A⁻¹ = I`, solve against `A·x − b`, rank against `columns − null space`, transpose against a double transpose; a singular matrix answers `reason: "singular_matrix"` instead of failing |
| `advanced.eigen` | eigenvalues, multiplicities and eigenvectors | every eigenvector is checked against `A·v = λ·v`; the largest residual is reported |
| `advanced.stats` | count, sum, min, max, range, mean, median, mode, quartiles, IQR, population and sample variance and standard deviation | mean × count is compared with the sum and the variance must be non-negative |
| `advanced.series` | Taylor expansion to a requested order, with each coefficient | every coefficient is compared with `f⁽ⁿ⁾(a)/n!`; a mismatch is counted and reported |
| `advanced.sample` | numeric samples of an expression for plotting | undefined and infinite points are dropped |
| `checkUnits` | dimension vectors for both sides of an equation, the quantity name, and the SI base form (`m·kg·s^-2`) | sums are checked term by term, so `kg*m/s^2 + N` passes and `J + N` is refused; quantity words such as `force` resolve to their SI dimensions |
| `convertUnits` | a numeric conversion between units of the same quantity | refused when the two units measure different dimensions |
| `verifyCode` | runs a fenced snippet in the existing sandbox and compares stdout | `matchMode` is `exact`, `numeric` (relative tolerance, so `0.30000000000000004` matches `0.3`) or `contains`; several acceptable outputs may be supplied; a timeout is a refusal, not a match |

Every tool returns `ok` (it ran) apart from `verified` (its result was cross-checked),
so a computed number is never presented as a checked one. `verify.js` maps those
verdicts to `pass`, `warn` or `fail` in one place (`verificationOf`) and folds them
into the same `checks` list as maths and grounding, so `meta.verified` and the
confidence score reflect every tool that ran.

### Diagrams (`server/ai/diagrams.js`)

`buildDiagram({ kind })` returns server-rendered SVG:

- `plot` — samples the expression through `advanced.sample` and draws axes, grid and one
  path per expression; expression input is validated before it reaches SymPy;
- `flow` — numbered boxes for a method, connected top to bottom;
- `concept` — a centre node with labelled branches.

All text is escaped. Expressions that are not mathematical are refused with
`invalid_expression` instead of being passed through. The chat path extracts an
expression from phrases such as "plot the graph of x^2 from -3 to 3" and attaches the
SVG as `meta.diagram`.

### Teacher tools (`server/ai/teacher.js`)

Every artefact is generated from the curated knowledge pack and the quiz bank, so it
carries its sources:

- lesson plan: objectives, six-block timeline that adds up to the requested minutes,
  misconceptions, checks, differentiation and homework;
- question paper: multiple-choice items from the bank, short answers from entry checks,
  long answers from worked examples, with an answer key and mark totals;
- assignment: tasks, marks and rubric;
- evaluation: marks multiple-choice exactly, numbers with tolerance, and text by key
  idea coverage; anything uncertain is returned as `needs-review` rather than guessed;
- class report: attempts, accuracy, active days and weakest topics per student over a
  window, with next actions.

### Storage (`db/schema.sql`, `server/ai/db.js`, `server/ai/store.js`)

The store keeps the same in-memory document API, but persistence is pluggable:

- `json` (default) — the existing atomic JSON file;
- `pglite` — embedded Postgres, used by the database tests and offline installs;
- `postgres` — node-postgres pool against `DATABASE_URL`.

Each table keeps the full record in `data` and promotes the columns used for filtering
(college, user, kind, timestamps), so loading returns exactly what was saved and reports
do not scan JSON. Writes are diffed per collection with content hashes, so a chat turn
does not rewrite every document. `scripts/migrate-store.mjs` imports an existing JSON
store; re-running it converges the database to the file.

### Security (`server/ai/security.js`)

- a capability matrix (`ai.chat`, `ai.teacher.tools`, `ai.audit.read`, `ai.privacy.delete`,
  …) with `can`, `requireCapability` and `capabilitiesFor` used by the routes;
- an audit log in the store, scoped to a college, readable by administrators, with email,
  phone and long numbers redacted before storage;
- a per-user hourly quota next to the existing global limiter;
- privacy endpoints that export and delete a user's own AI data after an explicit
  `DELETE` confirmation.

### Voice (`src/useSpeech.js`, `POST /api/ai/speech`)

Dictation uses the browser speech engine where available; the server endpoint
transcribes recorded audio when a transcription provider is configured. Read-aloud uses
the system voice, so it costs nothing and works offline.
