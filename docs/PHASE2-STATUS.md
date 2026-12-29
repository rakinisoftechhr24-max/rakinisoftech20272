# Phase 2 status

Audit and plan: `docs/PHASE2-PLAN.md`. This page records what shipped, what is
deliberately limited, and how each claim is checked. Check results and how to run
them: `docs/TEST-REPORT.md`.

## Completed

| Area | Implementation | Evidence |
| --- | --- | --- |
| Subject agents | `server/ai/agents.js` — twelve agents with shared rules, a per-subject method and a level guide | `test:ai:unit` agent checks, `/agents` |
| Adaptive teaching | `server/ai/adaptive.js` — depth, pacing, vocabulary, accommodations, exam countdown, recent-accuracy input | unit checks for weak/strong topics, dyslexia wording, exam mode, 1-of-4 accuracy |
| Answer adaptation | `server/ai/engine.js` — adaptation in the prompt and `meta.adaptation` | browser test reads the adaptation block |
| Document grounding | `meta.sources` with page and relevance, plus a grounding check | citation checks in `test:ai` |
| Classification | topic id and name count as keywords (`topicVocabulary`) | "explain differentiation" routes to `mathematics/differentiation` |
| Taxonomy | `exam-strategy`, `time-management`, tuned `study-plan`, physics unit vocabulary | routing checks in `test:ai` |
| Advanced maths | `tools/advanced.js` — systems, matrices (including `solve`), eigen, statistics, series, sampling | every result is cross-checked: solutions substituted back (`maxResidual` 0), determinant against LU, inverse against `A·A⁻¹ = I`, rank against the null space, eigenvectors against `A·v = λ·v`, series coefficients against `f⁽ⁿ⁾(a)/n!` |
| Units | `tools/units.js` — dimension vectors, sums, SI base form, quantity names, conversion | `kg*m/s^2 + N` consistent and `J + N` refused; `N` reads as `m·kg·s^-2`; 90 km/h converts to 25 m/s, kg → s refused |
| Code sandbox | `tools/code.js` — fenced snippets run in the existing sandbox | `print(2 ** 3)` returns 8 and matches; `0.1 + 0.2` matches `0.3` only in `numeric` mode; a list of acceptable outputs and `contains` are supported; a timeout is a refusal |
| Verification | `verify.js` `verificationOf` maps every tool result to `pass`/`warn`/`fail` and `/verify` returns that verdict next to the result | `test:ai` asserts the verdicts: a passed system, a `warn` for a contradiction, a `fail` for a wrong expected output |
| Diagrams | `diagrams.js` — plots, flowcharts, concept maps as escaped SVG | unit checks for paths, boxes, escaping and refusal of non-mathematical input; browser test finds the `x^2` plot |
| Voice | `src/useSpeech.js` dictation and read-aloud; `POST /api/ai/speech` | UI falls back gracefully; endpoint returns `503` when unconfigured |
| Teacher tools | `server/ai/teacher.js` — plans, papers, assignments, evaluation, class report | `test:ai` builds a plan whose blocks sum to the requested minutes, marks a correct MCQ, reads a class report; the studio built a 45-minute plan, a 13-mark paper and a class report in the browser |
| Teacher UI | `src/AITeacherStudio.jsx` — teacher-only studio view | browser test opens the tutor as a teacher; the studio tab is absent for students |
| Student UI | profile panel, diagram rendering, listen buttons, mic button, language strip | browser test saves a profile and renders a plot; the language choice survives a reload |
| Multilingual teaching | `server/ai/lang/*` and `src/languages.js` — nine languages (`en mr hi te ta kn gu pa bn`) with curated answers, worked examples, practice and voice hints | `test:ai` asks in eight scripts and checks each answer is in its own script and keeps the formula; `test:ai:unit` checks the language matrix |
| Storage | `db/schema.sql`, `server/ai/db.js`, `store.js` backend switch, `scripts/migrate-store.mjs` | `test:ai:db`: schema, round trip, change detection, row deletion, JSON import |
| Security | `server/ai/security.js` — capability matrix, audit log with redaction, per-user quota, privacy export and delete | `test:ai` asserts student 403s, admin audit read, export, delete with confirmation, audited deletion and a 429 quota on a second API; `test:ai:unit` checks the matrix, redaction and the limiter |
| Docs | architecture, API, setup, schema, plan, this page and `docs/TEST-REPORT.md` | — |

## Deliberately limited

- **Voice** — dictation depends on the browser engine (Chrome and Edge); the server
  endpoint needs a transcription provider, so it answers `503` when none is configured.
  Read-aloud uses the system voice and does not stream sentence by sentence.
- **Database** — the store still loads the college dataset into memory and writes changed
  collections, because every existing caller expects a whole-document API. It is durable
  in Postgres and safe for several replicas only if they do not write concurrently; a
  per-row repository would be the next step before heavy multi-tenant use.
- **Question papers** — multiple-choice items come from the curated bank, so a paper can
  only use subjects and topics the bank covers; short and long answers are derived from
  the same topics. `count` controls the multiple-choice section only.
- **Grading** — multiple choice and numeric answers are exact; free text is marked by key
  idea coverage and anything uncertain is returned as `needs-review` for a teacher.
- **Diagrams** — plots are single-variable functions of `x` within a bounded range; flow
  and concept diagrams are linear layouts, not a general graph layout engine.
- **Audit log** — stored in the same store (capped at 5,000 rows per college) rather than
  an append-only external sink.
- **Quota** — the per-user counter lives in the API process, so a restart clears it and
  several replicas each keep their own numbers. The window is one hour.
- **Languages** — curated answers exist in nine Indian languages for the topics the
  knowledge pack covers; anything else falls back to the English answer with a note.

## Not started

- Flutter/React Native clients.
- Class-shared knowledge bases and a teacher review queue for uploads.
- Institution analytics across colleges.
- A per-row repository that lets replicas share the AI store under concurrent writes.
