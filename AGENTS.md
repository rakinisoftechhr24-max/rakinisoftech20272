# Repository notes for coding agents

Rakini Smart Education is a React + Vite frontend (`src/`) with an Express API
(`server/`) and Supabase-backed assignments. `npm run dev` starts Vite on port
12000 and the API on 8787; `/api` is proxied by `vite.config.js` for both the
dev server and `vite preview`. `vite preview` binds every interface (`host: true`)
because the sandbox gateway reaches the container by IP, not by localhost.

Python needs `sympy` for the symbolic maths engine, `pypdf` for the result and exam
suites, and `edge-tts` for the key-free neural voices behind Read aloud; all three
are installed with `pip3 install sympy pypdf edge-tts`. Without `edge-tts` the TTS
route answers 503 `no_voice_provider` and the browser voice is used instead.

## Layout

- `src/App.jsx` — shell, sidebar navigation, role-specific page routing. Pages
  are rendered from a single conditional chain; add new pages there and to
  `adminNavigation` / the teacher and student navigation arrays.
- `src/CodeLab.jsx` — Code Lab page (lazy-loaded): Monaco editor, run console,
  problems, Python step debugger, standard input.
- `src/CodeEditor.jsx` — thin Monaco wrapper exposing an imperative handle
  (`replaceAll`, `insertAtCursor`, `setMarkers`, `highlightLine`, ...).
- `src/monacoSetup.js` — Monaco theme and worker wiring. Worker imports must use
  the package export map, for example
  `monaco-editor/language/typescript/ts.worker?worker` (not `esm/vs/...`).
- `src/HandwritingBoard.jsx` — canvas board, pen/upload input, review list, live
  sync into the editor. Recognition itself lives in `src/handwriting/`:
  `preprocess.js` (smoothing, deskew, line and word grouping, ink rendering),
  `engine.js` (Tesseract worker, word-level recognition, confidence handling),
  and `codeAssist.js` (symbol repair, spacing, `linesToCode()`).
  Recognise one word at a time (PSM 8); whole-line modes (PSM 7) misread pen
  strokes as dashes.
- `src/codeLabData.js` — language templates, detection rules, error hints.
- `server/codeRunner.js` — local compile/run for 19 languages plus the Python
  tracer. `server/index.js` exposes `/api/code/run`, `/api/code/debug`, and
  `/api/code/languages` behind a rate limiter.
- `server/codeProjects.js` — file-backed project store (`server/data/`, git
  ignored) for assignments, drafts, submissions, reviews, and notifications.
  Every record carries `collegeId` and every query filters on it.
- `src/TeacherProjects.jsx` / `src/StudentProjects.jsx` — project assignment,
  monitoring, review, and student submission views used by `CodeLab.jsx`.
- `src/codeProjectsClient.js` — project API client, demo identity headers,
  localStorage drafts, offline queue, and response caches.
- `server/codeWorkspaces.js` — file-backed personal project store
  (`server/data/code-workspace.json`): CRUD, share-as-assignment, submit for
  review, review inbox.
- `src/WorkspaceProjects.jsx` — the **My projects** tab for both roles.
- `server/aiRoutes.js` — every `/api/ai/*` route (chat with SSE, documents, quiz,
  progress, profile). Mounted in `server/index.js` right after the exam-office
  routes and gated by the same identity resolver, so anonymous calls are 401.
- `server/ai/engine.js` — the teaching engine: plan → route → ground → answer →
  verify. `streamAnswer` is the single source of truth; `answerOnce` just collects
  it, so the streaming and JSON paths can never drift.
- `server/ai/classifier.js` — subject/topic/intent/level detection. Keyword
  vocabulary lives in `server/ai/taxonomy.js`; adding a subject means adding it
  there plus an agent in `server/ai/agents.js`.
- `server/ai/knowledge.js` — curated, source-named teaching entries. Every entry
  must name a real textbook; nothing generated goes in this file.
- `server/ai/rag.js` — chunking, hashed embeddings, BM25 hybrid search and page
  citations. `server/ai/pdf.js` extracts PDF text page by page.
- `server/ai/tools/math.js` — SymPy bridge. Expressions are whitelisted by
  character set and identifier, then run in a separate `python3` process with a
  timeout; keep it that way rather than evaluating maths in Node.
- `server/ai/verify.js` — independent checks (maths, citations, grounding) and the
  confidence score. Answers that fail are labelled unverified, never silently
  passed.
- `server/ai/model/` — the only place that talks to a language model, speech
  service or embedding API. `registry.js` lists the eight providers with their
  protocol, model host and env key; `chatapi.js` / `messagesapi.js` /
  `generateapi.js` are the OpenAI, Anthropic and Gemini wire formats;
  `voice.js` holds the five speech providers and the maths-to-speech rewrite.
  `index.js` resolves configuration (saved settings, then environment), builds
  the fallback chain and exports `chatComplete`, `streamChat`, `embedTexts`,
  `transcribeAudio`, `probeProvider`. Never call `fetch` on a provider from
  anywhere else.
- `server/ai/model/understand.js` — model-driven question understanding. It sends
  one small JSON-only request (`RAKINI-ROUTE-JSON v1`, 220 tokens, 8 s) and
  validates the reply against the taxonomy; anything unknown, unparsable or late
  returns `null` so the keyword classification in `server/ai/classifier.js` stands.
  `applyUnderstanding` merges the two and never overrides a subject the student
  fixed by picking a teacher. Every answer carries `meta.understanding`.
- `server/ai/access.js` — college-managed vs independent subject access, the
  allocation store and `guardSubjectAccess`. The chat route calls it before the
  engine, so an out-of-scope subject answers `teacher_not_allowed` rather than
  being quietly answered.
- `src/AITutor.jsx` — the AI Teacher workspace: subject chips, the teacher
  picker, the stage header with the voice control, the streaming thread (KaTeX
  and RichText), the Insight/Documents/Practice panel, and the subject chooser
  for independent students. `src/aiClient.js` holds the fetch and SSE plumbing;
  `src/aiRichText.jsx` renders the answer markdown; `src/aiTutor.css` is scoped
  to `.ai-*` classes.
- `src/AITeacherStudio.jsx` — admin tabs (lesson plan, question paper, class
  report, model settings, subject access). `AIModelSettings.jsx` is the
  provider/key/fallback form and `AISubjectAllocation.jsx` the per-student
  subject picker.
- `src/projectReport.js` — jsPDF project report (details, numbered source, run
  output or error report, page footer) with download and print entry points.
- `scripts/e2e-platform.mjs` — Playwright regression for projects, reviews,
  shared assignments, PDF export, and handwriting (`npm run test:e2e`; needs the
  dev servers and Chromium).
- `server/examResults.js` — file-backed result store
  (`server/data/exam-results.json`): config and grading rules, class register,
  exams (one per class, subject structure snapshotted at creation), marks,
  result/analysis snapshots, corrections, and the audit trail. Every exported
  function starts with `await ensureStore()` because the store loads lazily.
- `server/resultRoutes.js` — `/api/results/*` routes plus the server-side xlsx
  ledger export. `registerResultRoutes` is wired in `server/index.js` with
  `resolveResultIdentity` (admin, teacher, or student) and a dedicated
  `resultRateLimit`; never reuse the code-execution limiter, it is far too low
  for a UI that issues a dozen reads per screen.
- `src/ResultManagement.jsx` — admin workspace: exam list, stage timeline,
  marks grid, verify/finalize, results, ledger, analysis, corrections, classes
  and subjects, grading rules.
- `src/ResultTemplateDesigner.jsx` — admin PDF template designer (pdf.js canvas,
  click to place fields, save, sample render). Lazy-loaded so pdf.js stays out
  of the Results chunk.
- `src/resultPdf.js` — jsPDF default statement, ledger, and analysis PDFs plus
  the pdf-lib template overlay (`createTemplateResultsPdf` copies the uploaded
  page once per student, then draws values at top-left coordinates converted
  with `height - y`).
- `src/resultsClient.js` — results API client, demo identity headers for all
  three roles, `buildRegistryPayload`, and `seedSubjectsForClass`.
- `src/TeacherResults.jsx` / `src/StudentResults.jsx` — subject-scoped teacher
  reports and a student's own published statements. `TeacherMarksEntry.jsx`
  uses the same page to enter marks for open examinations.
- `api.saveMarks(examId, marks)` takes a **flat array** of
  `{ subjectId, studentId, internal, external, practicalInternal, practicalExternal, absent }`.
  Wrapping it in another object silently fails with "No marks were sent."
- `scripts/e2e-results.mjs` — Playwright regression for the whole result flow,
  including template overlay and role scoping (`npm run test:results`).
- `server/examOffice.js` — examination office domain logic on the **same**
  store as `examResults.js` (it calls `storeHandle()` and reuses `createExam`,
  `getConfig`, and `ResultError`). Collections: `holidays`, `forms`,
  `applications`, `halTickets`, `notifications`, `timetables`, `counters`,
  `templates`. Class names are not stored on students, so resolve them with
  `classNameOf()`; student records only carry `classId`.
- `server/examOfficeRoutes.js` — `/api/exams/*` routes (overview, holidays,
  forms, applications, fees, hall tickets, hall-ticket template, timetables,
  backlogs, student views). Wired in `server/index.js` with the same identity
  resolver and rate limiter as the results routes.
- `src/ExamManagement.jsx` — admin examination office: overview, forms,
  applications, fees, backlogs, holidays. Delegates hall tickets to
  `ExamHallTickets.jsx` and scheduling to `ExamTimetable.jsx`.
- `src/StudentExams.jsx` — student application flow (fee payment, lock,
  notifications) and the student's own hall tickets.
- `src/hallTicketPdf.js` — jsPDF default hall ticket plus the pdf-lib template
  overlay (`createTemplateHallTicketsPdf`). `hallTicketRows()` flattens a ticket
  into one row per theory/practical/backlog paper and is shared by both.
- `ResultTemplateDesigner.jsx` is generic: pass `template`, `fieldGroups`,
  `fieldLabels`, `sample`, `saveTemplate`, and `buildPdf` to reuse the click-to-
  place canvas for another PDF (hall tickets do exactly that).
- `scripts/e2e-exams.mjs` — Playwright regression for the examination office,
  including practical/theory gap validation, holiday exclusion, class-wise hall
  ticket numbering, and backlog detection (`npm run test:exams`).

## Gotchas

- React runs in `StrictMode`; effects mount twice in development. Reset
  `requestAnimationFrame` ids in cleanup or the second mount never draws.
- The API's CORS middleware rejects unknown origins. In development the Vite
  proxy strips the browser `Origin` header; for other deployments set
  `APP_ORIGIN` in `.env` to the frontend origin.
- Handwriting OCR assets live in `public/tesseract` and are generated by
  `npm run setup:ocr`. They are git-ignored. Use the `4.0.0` (fast) English
  model; the `4.0.0_best` model fails against the LSTM WebAssembly core.
- Tesseract.js picks `tesseract-core-relaxedsimd-lstm.wasm.js` on some CPUs, so
  keep the lstm, simd-lstm, and relaxedsimd-lstm cores in `public/tesseract/core`.
- Code execution is a teaching sandbox: temporary directory plus `prlimit`
  caps (`--nproc=2048`, Dart needs the headroom), no network isolation.
- Handwriting recognition runs per word. Lowering it back to whole-line
  recognition makes ink read as dashes, so keep the word grouping in
  `src/handwriting/preprocess.js` aligned with `readLine()` in `engine.js`.
- Project endpoints take identity from a Supabase bearer token when Supabase is
  configured, otherwise from `x-rakini-*` demo headers. Do not treat the demo
  headers as authentication.
- `npm run setup:ocr` must run once per checkout: `public/tesseract/` is
  generated from `node_modules` and git-ignored. The script copies every LSTM
  core build because tesseract.js picks plain, SIMD or relaxed SIMD at runtime;
  copying only the plain/SIMD pair breaks recognition in Chromium.
- The result store starts empty, which leaves teacher and student views with no
  class scope, so `ResultManagement` syncs the register automatically on the
  first admin visit when the server reports no students.
- `npm run test:all` runs the three suites with a fresh API and empty
  `server/data/` per suite; run the individual suites only after clearing the
  store and restarting the API yourself.
- To exercise the model path without a vendor key, point the `custom` provider at
  a local OpenAI-compatible stub (`PUT /api/ai/admin/providers` with
  `baseUrl: http://127.0.0.1:<port>/v1`), then revert with `{"provider":"none"}`.
  The chat payload reports `provider: "language-model"` and the stub's `model`
  when the answer really came from the model.
- `node --watch` keeps the previous module state on restart only when the file
  changes; deleting `server/data/code-projects.json` while the API runs leaves
  the in-memory store intact. Restart the API after clearing it. The same
  applies to `server/data/exam-results.json`.
- Result marks are validated against the subject structure, so any change to
  `theoryInternalMax`, `theoryExternalMax`, or the practical maxima must happen
  before marks are entered. `updateExam` refuses to drop a subject that already
  has marks.
- Finalized, generated, and published examinations reject marks writes with a
  409. Corrections are the only path back: approving one sets the exam back to
  `verified`, deletes the stored results and analysis for that exam, and clears
  the affected stage timestamps.
- The result PDF and the ledger must keep reading the stored snapshots in
  `store.results` rather than recomputing from `store.marks`; that is what keeps
  the printed statement and the ledger identical after a correction.
- Class ids are slugs of the class name (`Grade 10 · A` → `grade-10-a`) on both
  the client (`classIdOf`) and the server (`slug`). Keep them in sync.
- The AI store is `server/data/ai/store.json`, cached in memory by
  `server/ai/store.js`. Deleting the file while the API runs does not clear the
  cache; restart the API (or the suite) after clearing it.
- `npm run test:ai` must run against a clean AI store: `rm -rf server/data/ai`
  first. It also needs the web server on :12000 and Chromium for the UI checks.
- With `AI_PROVIDER=none` the engine answers from `server/ai/knowledge.js`, SymPy
  and retrieved documents. Do not add code paths that assume a model is present:
  `llmConfigured()` gates them, and the offline answer must stay honest about its
  limits.
- Retrieval drops passages below 0.15 relevance. Lowering that floor makes
  unrelated chapters get quoted as sources, which the citation check and the
  "unrelated question" test will catch.
- Maths extraction strips leading phrases ("what is the derivative of …") before
  matching. If you add a verb, add it to `LEADING_PHRASES` in
  `server/ai/tools/math.js`, otherwise the verb ends up inside the expression.
- The AI store now has three backends: `json` (default), `pglite`, `postgres`
  (`server/ai/db.js`, `db/schema.sql`). `store.js` keeps the whole-document API, so
  new code should go through `read`/`mutate` rather than talking to the database.
- `npm run test:ai:unit` and `npm run test:ai:db` need no servers. `test:ai:db` runs
  PGlite in a temp directory; `npm run migrate:store` imports a JSON store and is safe
  to re-run.
- Authorisation lives in `server/ai/security.js`: add a capability there and call
  `guard(identity, "<capability>")` in the route instead of testing roles inline.
  Teacher routes must record an audit entry with `recordAudit`.
- `test:ai` proves privacy and quota without touching the shared test student: the
  privacy checks run on the `ai-privacy-student` identity and are deleted at the end,
  and the quota check spawns a second API on :8799 with `AI_USER_RATE_LIMIT=3` and a
  temp `AI_STORE_DIR`. The quota counter is in-process, so restart the API to reset it.
- `test:ai` ends with a stub OpenAI-compatible server (`startStubProvider` in
  `scripts/e2e-ai.mjs`) that answers routing prompts with JSON and answer prompts
  with text. It saves the provider through `PUT /admin/providers` and disconnects it
  again, so the model path is covered without a vendor key. Nothing else in the
  suite may leave a provider configured — the offline checks assume `none`.
- The privacy UI lives in the Profile tab of the tutor (`src/AIProfilePanel.jsx`):
  export downloads the JSON, delete needs the literal `DELETE`. Keep both behind the
  same capability names so the server stays the authority.
- Every AI answer's `meta` carries `adaptation`, `diagram`, `units` and `code` when
  those tools ran. It also always carries `understanding` (`source: "model"` or
  `"keywords"`) and `access`. The UI reads them directly; keep the keys stable.
- Verifiers report two separate things: `ok` (the tool ran) and `verified` (its own
  result was cross-checked). Systems substitute their solutions back, matrices compare
  two algorithms, series compare coefficients with `f^(n)(a)/n!`. Never set `verified`
  from `ok`; a claim that cannot be cross-checked must stay `warn`.
- `/api/ai/verify` and the answer panel share one verdict policy (`verificationOf` in
  `server/ai/verify.js`). A student's own equation or expected output is `strict`, so a
  mismatch is `fail`; a finding about their claim inside a chat answer is a `warn`.
- Code output comparison has `exact`, `numeric` (relative tolerance) and `contains`
  modes, and `expectedOutput` may be a list. Use `numeric` for floating point: exact
  comparison of `0.1 + 0.2` against `0.3` must stay a mismatch.
- Teacher artefacts come from the knowledge pack and the quiz bank only. Do not add a
  model-generated question paper: the answer key must stay traceable to a source.
- Diagram SVG is generated and escaped on the server; the client renders it with
  `dangerouslySetInnerHTML`. Never pass user text into that SVG unescaped.
- The AI teacher speaks nine languages (`en mr hi te ta kn gu pa bn`). Wording lives
  in `server/ai/lang/`: `catalog.js` (the list and per-language capabilities),
  `frames.js` (section headings and fixed phrases), `content-a/b/c.js` (curated
  answers per topic), `termbank.js` (subject vocabulary plus formula and unit terms)
  and `teaching.js` (the composer). `pick.js` resolves the language: request in the
  message, then saved profile preference, then the question's own language.
- `src/languages.js` mirrors the catalogue for the selectors; add a language in both
  places or the selector and the API disagree.
- The keyword classifier only reads English, so `server/ai/engine.js` corrects the
  subject from term-bank hits when the question is in another script. Tokenising
  uses `[\p{L}\p{M}\p{N}]` (see `server/ai/classifier.js`) — an ASCII word regex
  silently breaks Indic uploads and questions.
- Curated answers must be written in the target script, not transliterated filler.
  Formula notes in the verified pack are English prose and are shown for English
  answers only.
- Every Indic script in the UI needs a font face. The Noto faces are loaded in
  `src/styles.css` and applied to `.ai-rich*`, `.ai-question` and the answer bodies
  in `src/aiTutor.css`; headings and buttons need the same stack or Telugu, Tamil,
  Kannada, Gujarati, Gurmukhi and Bengali render as boxes.
- Result/exam suites need `pypdf` (or `pdftotext`) to read the PDFs they assert on;
  without it the PDF checks fail even though the app is fine.

- Provider keys are write-only from the browser's point of view: the settings
  form loads an empty key field and the server returns only a masked form. Any
  code that "tests" or "saves" a provider must therefore fall back to the stored
  key when the field is blank, or it will fail with "needs a base URL, a model
  and a key".
- A saved provider setting beats the environment, so a workspace left pointing at
  a local mock (for example `http://127.0.0.1:8799/v1`) answers from the verified
  notes with an honest note once that process stops. Saving an empty provider in
  the admin screen clears the model, base URL and key and returns to env config.
- The router honours the `agentId` the student picked while the question belongs to
  that teacher's subjects. When the question clearly belongs to another subject it
  routes to that subject's teacher and sets `meta.teacherNote`, so the answer is
  never delivered in the wrong persona.
- Access has two levels. Picking a teacher or subject that is not allocated is a
  `403`. A free-form question outside the allocation is answered with
  `meta.access.outOfScope`, because refusing a one-off question breaks the tutor
  without protecting anything.
- Guided answers (the weak-topic depth) keep the key formula, so maths still
  reaches KaTeX; a Socratic scaffold that hides the formula leaves students with
  plain `^` text.
- Institutional writes need the confirmation phrase. Every ERP `POST` that changes a
  record (admissions, fee, payment, attendance, document status, evidence) rejects
  the call with `428 confirmation_required` unless the body carries
  `confirm: "CONFIRM"`; reads never need it.
- The ERP layer reads the student register through `registerSnapshot()`, which is the
  same `server/data/exam-results.json` store the results and examination offices use.
  Seed it with `POST /api/results/registry` before asserting on fees or attendance.
- `npm run test:erp` covers the ERP endpoints, the administrator assistant, report
  exports, role scoping and the document/practice pipeline. It is API-only and runs
  inside `npm run test:all`, so it needs no browser.
- Teaching levels are not one template with more text. `simple` compacts the
  beginner lesson (headings dropped, filler sentences cut), `research` uses the
  plan in `server/ai/teaching/research.js`, and `advanced`/`professional` use
  `applied.js`. Adding a level means adding a section plan and an entry in the
  expected-keys map in `server/ai/teaching/concept.js`, otherwise the structure
  check silently passes with the old plan.
- Research lessons must never invent a citation. There is no publication database
  behind this build, so the references section states that none are recorded and
  the hypotheses section labels itself as proposed work, not findings.
  `npm run test:levels` asserts that no `doi:`, `et al.` or link appears in any
  level's text.
- Speech speed is passed to edge-tts as `--rate=-25%`. The `--rate -25%` form fails
  because the CLI reads the value as a flag; the `=` form is required for any
  negative rate.
- Voice coverage is reported per language by `voiceCoverage()` with `keyFree` and
  `browserFallback` flags. Punjabi has no key-free server voice, so the client is
  told to use the device voice instead of being left to guess from an error.
- Report exports are stamped with their approval state (`DRAFT`/`APPROVED`, plus a
  stale-approval warning when the data changed after approval) in XLSX, PDF and
  DOCX, and returned in the `X-Report-Status` header for CSV and every download.
  An approval is keyed to a fingerprint of the report rows, so new records make it
  stale without anyone revoking it by hand.
- University/board formats live in `server/ai/admin/templates.js`. Each template
  names the fields this system cannot supply (`dataGaps`); the export prints them
  instead of leaving blank cells that read as zero.
- `GET /api/erp/accreditation/criteria` gives the IQAC view: per criterion, the
  available metrics, the missing ones, validated/pending document counts, a
  suggested owner and the open actions. Owners are suggestions, not assignments.
