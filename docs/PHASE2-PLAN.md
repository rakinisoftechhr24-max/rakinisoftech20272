# Phase 2 — technical audit and implementation plan

Audit date: 2026-12-29. Baseline: branch `ai-teacher-platform`, commit `94de05d`,
`npm run test:ai` green, `npm run test:all` green.

## 1. What exists

| Area | Files | State |
| --- | --- | --- |
| Routing | `server/ai/classifier.js`, `taxonomy.js`, `router.js`, `agents.js` | 12 agents, 12 subjects, ~100 topics, keyword + shape heuristics, collaborator routing |
| Knowledge | `server/ai/knowledge.js` | 24 curated entries, every one naming a real source |
| Retrieval | `server/ai/rag.js`, `pdf.js` | Page-accurate PDF text, sentence chunking, hashed embeddings, BM25 + cosine blend, relevance floor |
| Tools | `server/ai/tools/math.js` | SymPy in a separate process, whitelisted input: simplify, expand, factor, derivative, integrate, solve, evaluate, limit, verify |
| Answering | `server/ai/engine.js`, `providers.js`, `verify.js` | Offline composition from verified entries, optional OpenAI-compatible model, checks for maths/citations/grounding |
| HTTP | `server/aiRoutes.js` | 16 routes: status, agents, classify, chat (JSON + SSE), conversations, documents, quiz, progress, profile, health |
| UI | `src/AITutor.jsx`, `aiClient.js`, `aiTutor.css` | Agent rail, streaming thread, KaTeX, insight/documents/practice tabs |
| Data | `server/ai/store.js` | JSON file `server/data/ai/store.json`, cached in memory, atomic writes |
| Tests | `scripts/e2e-ai.mjs` | 60 checks: routing, maths, citations, honesty, injection, quiz, access, streaming, student and teacher UI |

## 2. Gaps this phase addresses

1. **Knowledge depth** — 24 entries cover one or two topics per subject. Many routed
   topics have no entry, so offline answers fall back to a scaffold.
2. **Agent prompts** — competent but uniform; they do not state per-subject method
   discipline (e.g. chemistry balancing, engineering assumptions, language register).
3. **Retrieval** — single-pass scoring, no section metadata, no diversity control, so
   four near-identical chunks can crowd out the one passage that answers the question.
4. **Input formats** — PDF and text only. DOCX/PPTX return 415, images and audio are
   not accepted, so scanned notes cannot become knowledge.
5. **Adaptivity** — profile stores level, language, goals and weak topics, but the
   engine does not vary depth, examples or pacing from them, and there is no
   learning history beyond quiz rows.
6. **Verification** — maths covers single expressions. Systems of equations, matrices,
   statistics, dimensional analysis and code output are unchecked.
7. **Visuals** — no diagrams, graphs or flowcharts.
8. **Voice** — none.
9. **Teacher tooling** — teachers get the student workspace and nothing else: no lesson
   plans, question papers, assignment creation, evaluation or class reports.
10. **Persistence** — JSON file only, single process, no migrations.
11. **Security** — identity and rate limiting exist; there is no audit trail, no
    privacy export/delete, no per-user quota, and role checks are implicit.
12. **Tests** — one e2e suite; no unit tests for retrieval, extractors, verification,
    repository or RBAC.

## 3. Environment constraints found

| Constraint | Consequence |
| --- | --- |
| No `psql`/`mysqld` in the sandbox, no package lists to install them | Postgres schema and repository are exercised against PGlite (real PostgreSQL 19 compiled to WASM) in tests; production uses `pg` over the identical SQL |
| `poppler-utils` absent | PDF text assertions fall back to `pypdf` (already done in Phase 1) |
| OCR assets present locally (`public/tesseract`, eng traineddata) | Image and handwritten-note ingestion runs server-side through tesseract.js with no network |
| No `ffmpeg`, no speech model | Audio ingestion uses the configured provider's transcription endpoint when a model is set, and returns 501 with guidance otherwise; live voice uses the browser's Web Speech API |
| SymPy is not preinstalled in a fresh container | `pip install sympy` documented; the verifier degrades to "unavailable" rather than failing requests |

## 4. Plan

| # | Work | Deliverable | Status |
| --- | --- | --- | --- |
| 1 | Knowledge expansion to 60 entries, 5 per subject, each with a real source | `server/ai/knowledge.js` (67 entries) | done |
| 2 | Agent prompt overhaul for all 12 agents | `server/ai/agents.js` | done |
| 3 | RAG v2: section metadata, RRF fusion, MMR diversity, citation with section | `server/ai/rag.js` | done |
| 4 | Multimodal ingestion: DOCX, PPTX, images/handwriting (OCR), audio (provider) | `server/ai/extractors/*.js`, `/api/ai/documents` | done |
| 5 | Adaptive teaching from age, grade, level, language, history, weak topics | `server/ai/adaptive.js`, engine + profile | done |
| 6 | Extended verification: systems, matrices, statistics, units, code output | `server/ai/tools/*.js`, `verify.js` | done |
| 7 | Diagram generation: plots, flowcharts, concept maps (SVG) | `server/ai/diagrams.js`, `/api/ai/diagram` | done |
| 8 | Voice teacher: browser STT/TTS, provider transcription endpoint | `/api/ai/speech`, `src/useSpeech.js` | done |
| 9 | Teacher controls: lesson plans, question papers, assignments, evaluation, class reports | `server/ai/teacher.js`, `/api/ai/teacher/*`, `src/AITeacherStudio.jsx` | done |
| 10 | Database: Postgres schema, migrations, repository, JSON import | `db/schema.sql`, `server/ai/db.js`, `scripts/migrate-store.mjs` | done |
| 11 | Security: RBAC matrix, audit log, privacy export/delete, per-user quota | `server/ai/security.js`, `/api/ai` security, audit and privacy routes | done |
| 12 | Tests: unit, integration, security, DB, e2e; both roles | `scripts/test-ai-unit.mjs`, `test-ai-db.mjs`, `e2e-ai.mjs` | done |
| 13 | Documentation: architecture, API, setup, schema, report | `docs/AI-*.md`, `docs/TEST-REPORT.md`, `docs/PHASE2-STATUS.md` | done |

Backward compatibility: every Phase 1 route keeps its path, request shape and
response fields. New fields are additive; new routes sit under new paths.

## 5. Verification approach

- `scripts/test-ai-unit.mjs` — pure functions: retrieval scoring and fusion,
  extractors, adaptive rules, verification, diagram generation, RBAC matrix.
- `scripts/test-ai-db.mjs` — migrations, repository CRUD, JSON import, audit rows,
  against PGlite; the same SQL runs on `pg` in production.
- `scripts/e2e-ai.mjs` — unchanged contract tests plus the new surfaces.
- `scripts/test-all.mjs` — runs results, exams, AI and platform suites.
