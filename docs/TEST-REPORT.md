# Test report — AI teacher

Last full pass: 2026-12-29, branch `ai-teacher-platform`.

## How to run

| Command | Needs | Covers |
| --- | --- | --- |
| `npm run test:ai:unit` | nothing (temp store, local OCR assets) | extractors, chunking, retrieval, knowledge pack, adaptive rules, verification, diagrams, languages, security |
| `npm run test:ai:db` | nothing (PGlite in a temp directory) | schema, migration record, round trip, change detection, row deletion, JSON import |
| `npm run test:ai` | clean AI store, API on :8787, web on :12000, Chromium | 141 end-to-end checks: routing, maths and verification, citations, honesty, quiz, access, privacy, quota, streaming, student and teacher UI |
| `npm run test:all` | web on :12000, port 8787 free | results, exams, AI and platform suites, each against its own fresh API |

`test:ai` needs a clean store because the API caches the file store in memory:
`rm -rf server/data/ai` before the run, and restart the API afterwards.

## Result

| Suite | Checks | Result |
| --- | --- | --- |
| `test:ai:unit` | 141 | pass |
| `test:ai:db` | 12 | pass |
| `test:ai` | 141 | pass |
| `test:results` | pass | pass |
| `test:exams` | pass | pass |
| `test:e2e` | pass | pass |

## What the verification checks prove

| Claim | Where | Check |
| --- | --- | --- |
| A solved system really satisfies its equations | unit + `test:ai` | each solution is substituted back and `maxResidual` must be 0; a 3×3 system given as `2x - y = 1` (implicit product) solves to 2, 3, 1 |
| Contradictions and gaps are named, not guessed | unit + `test:ai` | `x + y = 3` with `x + y = 4` gives `consistent: false` and a `warn`; one equation in two unknowns gives `indeterminate: true` |
| Matrix answers are cross-checked | unit + `test:ai` | determinant against the LU diagonal product, inverse against `A·A⁻¹ = I` (residual 0), `solve` against `A·x = b`, rank against the null space dimension |
| A singular matrix is reported as such | unit + `test:ai` | inverse of `[[1,2],[2,4]]` returns `reason: "singular_matrix"` instead of a Python error |
| Eigenvectors satisfy their own definition | unit | `A·v = λ·v` for every eigenvector, largest residual 0 |
| Statistics agree with a textbook example | unit + `test:ai` | 2, 4, 4, 4, 5, 5, 7, 9 gives mean 5, σ 2, median 4.5, mode 4, Q1 4, Q3 6, IQR 2; mean × count equals the sum |
| Series coefficients are the Taylor ones | unit + `test:ai` | every coefficient is compared with `f⁽ⁿ⁾(a)/n!`, at 0 and at a non-zero point (the x³ term of sin is −1/6) |
| Dimensional analysis covers sums and conversions | unit + `test:ai` | `kg*m/s^2 + N` is consistent, `J + N` is refused as a `fail`, `N` reads as `m·kg·s^-2`, and 90 km/h converts to 25 m/s while kg → s is refused |
| Code output comparison is honest about numbers | unit + `test:ai` | `0.1 + 0.2` matches `0.3` in `numeric` mode, fails `exact`, `contains` finds a line, a list of acceptable outputs is honoured, and a wrong expectation is a `fail` |
| The verdict policy is shared | unit | `verificationOf` returns `pass`/`warn`/`fail` for the same result shapes the answer panel and `/verify` use |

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
- Series are Taylor expansions about one point; Laurent series and sums of infinite
  series are not handled.
- The unit table is a curated set of SI and common derived units; anything outside it
  is refused rather than guessed, and unit expressions do not take parentheses.
- Question papers draw multiple-choice items from the curated bank only.
