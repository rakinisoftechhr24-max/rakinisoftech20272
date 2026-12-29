# Phase 2 status

Audit and plan: `docs/PHASE2-PLAN.md`. This page records what shipped, what is
deliberately limited, and how each claim is checked.

## Completed

| Area | Implementation | Evidence |
| --- | --- | --- |
| Subject agents | `server/ai/agents.js` — twelve agents with shared rules, a per-subject method and a level guide | `test:ai:unit` agent checks, `/agents` |
| Adaptive teaching | `server/ai/adaptive.js` — depth, pacing, vocabulary, accommodations, exam countdown, recent-accuracy input | unit checks for weak/strong topics, dyslexia wording, exam mode, 1-of-4 accuracy |
| Answer adaptation | `server/ai/engine.js` — adaptation in the prompt and `meta.adaptation` | browser test reads the adaptation block |
| Document grounding | `meta.sources` with page and relevance, plus a grounding check | citation checks in `test:ai` |
| Classification | topic id and name count as keywords (`topicVocabulary`) | "explain differentiation" routes to `mathematics/differentiation` |
| Taxonomy | `exam-strategy`, `time-management`, tuned `study-plan`, physics unit vocabulary | routing checks in `test:ai` |
| Advanced maths | `tools/advanced.js` — systems, matrices, eigen, statistics, series, sampling | unit checks: x+y=5 / x-y=1 gives 3 and 2; det = 5; eigenvalues 2 and 3 |
| Units | `tools/units.js` — dimension vectors, quantity names, SI factors | N vs kg·m/s² consistent; J vs kg·m/s inconsistent; `force` resolves |
| Code sandbox | `tools/code.js` — fenced snippets run in the existing sandbox | `print(2 ** 3)` returns 8 and matches an expected output |
| Verification | `verify.js` adds `units` and `code` checks next to maths and grounding | `test:ai` asserts the checks list |
| Diagrams | `diagrams.js` — plots, flowcharts, concept maps as escaped SVG | unit checks for paths, boxes, escaping and refusal of non-mathematical input |
| Diagram in chat | expression extraction for "plot the graph of x^2 from -3 to 3" | browser test finds `.ai-diagram svg` |
| Voice | `src/useSpeech.js` dictation and read-aloud; `POST /api/ai/speech` | UI falls back gracefully; endpoint returns `503` when unconfigured |
| Teacher tools | `server/ai/teacher.js` — plans, papers, assignments, evaluation, class report | `test:ai` builds a plan whose blocks sum to the requested minutes, marks a correct MCQ, reads a class report |
| Teacher UI | `src/AITeacherStudio.jsx` — teacher-only studio view | browser test opens the tutor as a teacher; studio is hidden from students |
| Student UI | profile panel, diagram rendering, listen buttons, mic button | browser test saves an age and renders a plot |
| Storage | `db/schema.sql`, `server/ai/db.js`, `store.js` backend switch, `scripts/migrate-store.mjs` | `test:ai:db`: schema, round trip, change detection, row deletion, JSON import |
| Security | `server/ai/security.js` — capability matrix, audit log with redaction, per-user quota, privacy export and delete | `test:ai` asserts student 403s, admin audit read, data export |
| Docs | architecture, API, setup and this page | — |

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

## Not started

- Flutter/React Native clients.
- Class-shared knowledge bases and a teacher review queue for uploads.
- Institution analytics across colleges.
- Localisation of the knowledge pack beyond English entries.
