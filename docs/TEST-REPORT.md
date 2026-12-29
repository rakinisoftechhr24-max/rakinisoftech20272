# Test report — AI teacher

Last full pass: 2026-12-29, branch `ai-teacher-platform`.

## How to run

| Command | Needs | Covers |
| --- | --- | --- |
| `npm run test:ai:unit` | nothing (temp store, local OCR assets) | extractors, chunking, retrieval, knowledge pack, adaptive rules, verification, diagrams, languages, security |
| `npm run test:ai:db` | nothing (PGlite in a temp directory) | schema, migration record, round trip, change detection, row deletion, JSON import |
| `npm run test:ai` | clean AI store, API on :8787, web on :12000, Chromium | 129 end-to-end checks: routing, maths, citations, honesty, quiz, access, privacy, quota, streaming, student and teacher UI |
| `npm run test:all` | web on :12000, port 8787 free | results, exams, AI and platform suites, each against its own fresh API |

`test:ai` needs a clean store because the API caches the file store in memory:
`rm -rf server/data/ai` before the run, and restart the API afterwards.

## Result

| Suite | Checks | Result |
| --- | --- | --- |
| `test:ai:unit` | 117 | pass |
| `test:ai:db` | 12 | pass |
| `test:ai` | 129 | pass |
| `test:results` | pass | pass |
| `test:exams` | pass | pass |
| `test:e2e` | pass | pass |

## What the security checks prove

| Claim | Where | Check |
| --- | --- | --- |
| The matrix names only known roles and keeps teacher tools and the audit log away from students | unit | `SECURITY_MATRIX` shape, `can`, `capabilitiesFor` (case-insensitive), unknown capability refused |
| Audit details cannot leak personal data | unit | email, phone and long digits become `[email]`, `[phone]`, `[number]`; detail capped at 400 characters |
| The per-user quota allows exactly its limit, then refuses, per user and per college, and resets | unit | `createUserLimiter` with an injected clock |
| A student cannot read the audit log, an administrator can | `test:ai` | 403 for the student, 200 with entries for the admin |
| A user can export their own profile, conversations and documents and nobody else's | `test:ai` | export on a throwaway identity, every row names that user |
| Deleting needs the explicit confirmation and removes profile, conversations, documents and quizzes | `test:ai` | 400 without `DELETE`, 200 with it, export empty afterwards, shared student untouched |
| The deletion is audited and redacted | `test:ai` | admin audit lists `privacy_delete` for that user |
| The hourly limit returns 429 and does not affect a classmate | `test:ai` | second API on :8799 with `AI_USER_RATE_LIMIT=3`: three 200s, then 429, neighbour still 200 |

## How the quota test stays harmless

`test:ai` spawns its own API (`PORT=8799`, `AI_STORE_DIR` in the OS temp
directory and `AI_USER_RATE_LIMIT=3`) so the shared test student keeps its data
and its hourly budget. The privacy checks use the separate identity
`ai-privacy-student`, which is deleted at the end of the run.

## Known limits

- Voice: the server transcription endpoint answers 503 without a provider; dictation
  uses the browser engine.
- The quota lives in the API process, so a restart clears it and several replicas
  each keep their own counters.
- Diagrams are single-variable plots plus linear flow and concept layouts.
- Question papers draw multiple-choice items from the curated bank only.
