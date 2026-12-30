# Repository notes for coding agents

Rakini Smart Education is a React + Vite frontend (`src/`) with an Express API
(`server/`) and Supabase-backed assignments. `npm run dev` starts Vite on port
12000 and the API on 8787; `/api` is proxied by `vite.config.js`.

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
