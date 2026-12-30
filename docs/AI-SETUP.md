# Running the AI teacher

The AI teacher runs in two modes. Both are fully functional; the difference is
breadth, not correctness.

| Mode | Requires | Answers come from | Breadth |
| --- | --- | --- | --- |
| Verified notes (default) | nothing | 68 curated entries, SymPy, your uploaded documents | The curated topics plus whatever you upload |
| Model connected | a key, or a local model | the same evidence, written out by a language model | Any subject the agents cover |

Eight providers are supported out of the box — OpenAI, Anthropic, Google Gemini,
Groq, Mistral, OpenRouter, Ollama and any custom OpenAI-compatible gateway — and
an administrator can switch between them at runtime without a restart.

## 1. Start it

```bash
npm ci
npm run setup:ocr        # only needed for handwriting OCR in the exam module
pip install sympy        # enables the symbolic verifier (already installed in Docker)
pip install edge-tts     # key-free neural voices for Read aloud (already installed in Docker)
npm run dev              # web on :12000, API on :8787
```

Open `http://localhost:12000/?app=student` and choose **AI Tutor**. The badge in the
header reads "Verified notes mode" until a model is configured.

Check the service directly:

```bash
curl -s localhost:8787/api/ai/health
curl -s localhost:8787/api/ai/status \
  -H "x-rakini-role: student" -H "x-rakini-user: demo" -H "x-rakini-college: riverdale-academy"
```

## 2. Connect a language model

Two equivalent routes. Use the first for a school that manages keys centrally,
the second for a school that wants the administrator to change providers in the
UI.

**Route A — environment.** Put the key for the provider in `.env`; the provider
name selects it.

```bash
# .env
AI_PROVIDER=anthropic        # openai | anthropic | gemini | groq | mistral | openrouter | ollama | custom
ANTHROPIC_API_KEY=sk-ant-...
AI_MODEL=claude-sonnet-4-5
```

Local model, no key:

```bash
AI_PROVIDER=ollama
AI_MODEL=llama3.1
```

**Route B — admin UI.** Open **AI Tutor → Teacher studio → Model settings** as an
administrator. Choose the provider, type the model, paste the key and press
**Test connection**. The settings are stored per workspace in the AI store and
override the environment; keys are written once and returned to the browser only
in masked form (`sk-live••••4f2a`).

Both routes end in the same place: `GET /api/ai/status` reports
`configured: true` and the model name, and answers stream with the same evidence,
checks and citations attached.

### Fallback

Set a fallback provider (UI field or `AI_FALLBACK_PROVIDER`, plus
`AI_FALLBACK_MODEL` / `AI_FALLBACK_BASE_URL`). The engine tries each provider in
order and names the model that actually answered in `meta.model`. If every
provider fails, the request falls back to the verified-notes answer and the reply
says the model could not be reached — students never see a bare error page.

```bash
AI_PROVIDER=openai
AI_FALLBACK_PROVIDER=ollama        # keep answering if the hosted API is down
AI_FALLBACK_MODEL=llama3.1
```

### What the model is asked for

Each question sends two requests, not one:

1. **Read the question.** A small JSON-only call (`RAKINI-ROUTE-JSON v1`, at most
   220 tokens, 8 s timeout) returns the subject, topic, intent, language and a
   confidence for the question. It is what lets "why do leaves turn yellow in
   autumn" reach the biology teacher even though no keyword matches, and what
   releases a teacher the student picked for the wrong subject.
2. **Write the answer.** The teacher agent prompt with the verified entry, any
   symbolic result and the retrieved pages, exactly as before.

If the first call fails, times out, returns prose instead of JSON, or names a
subject/topic that does not exist, the deployment silently keeps the keyword
routing — nothing breaks, and `meta.understanding.source` tells you which reader
won. A model that answers the reading question badly therefore costs one wasted
call, never a wrong answer.

Turn the reading call off only by disconnecting the model; the keyword path is the
whole offline mode.

## 2b. Subjects, teachers and access

Every subject ships one or more teachers (Mathematics and Mathematics Exam Coach,
Physics and Physics Lab Tutor, and so on). A student picks a subject, then a
teacher, and the request carries both — `agentId` is honoured by the router
instead of being overridden by topic detection.

Access has three modes:

| Mode | Who decides the subjects | How it is set |
| --- | --- | --- |
| College-managed (`college`) | the institution | **Teacher studio → Subject access**: tick the subjects for a student |
| Independent (`independent`) | the student | **My subjects** in the tutor; saved to the student profile |
| Staff (`staff`) | nobody — every subject is open | derived from the role (teacher, admin) |

A student who is not allocated anything is independent. In college mode the
tutor shows a read-only banner and only the allocated subjects; the API answers
`teacher_not_allowed` if a student asks for a subject outside the allocation.

## 2c. Voice

Answers can be read aloud. The default voice provider is **Microsoft neural
voices (Edge)** — no key, no quota, and it covers English plus Hindi, Marathi,
Telugu, Tamil, Kannada, Gujarati, Bengali and Punjabi. Set
`AI_VOICE_PROVIDER=edge|openai|gemini|google|elevenlabs`, or switch it in the
same admin screen. Maths is converted to speech first
(`x = (−b ± √D) / 2a` is read as "x equals minus b plus or minus root D over
2a"), and every audio reply is labelled synthetic and names the voice used. The
browser's own speech synthesis is the last-resort fallback.

## 3. Tuning

| Variable | Default | Effect |
| --- | --- | --- |
| `AI_TEMPERATURE` | 0.3 | Lower is more literal; useful for exam answers |
| `AI_MAX_TOKENS` | 1400 | Upper bound per answer |
| `AI_TIMEOUT_MS` | 45000 | Provider timeout before fallback |
| `AI_MAX_QUESTION_CHARS` | 6000 | Rejects oversized prompts |
| `AI_RATE_LIMIT` | 600 | Requests per IP per minute |
| `AI_MATH_TIMEOUT_MS` | 12000 | SymPy process limit |

## 4. Documents

Students upload a PDF or paste text in the **Documents** tab. The server extracts
text page by page, chunks it, and answers from it with `[source: title, page N]`
citations. Retrieval is hybrid (BM25 + embeddings) with a relevance floor, so an
unrelated chapter is not quoted.

Limits: 5 MB PDF, 400 pages, 400,000 characters. DOCX/PPTX are not extracted yet.

## 5. What the system refuses to do

- Invent citations, statistics, book titles or research findings.
- Answer as if verified when no entry, passage or tool result supports the answer.
- Echo its own system prompt, even when a question asks for it.
- Execute arbitrary code through the maths input; expressions are whitelisted and
  run in a separate process.

## 6. Tests

```bash
npm run test:ai        # routing, maths, citations, quizzes, access control, UI, model path
npm run test:ai:unit   # routing validator, extractors, RAG, verifiers, security (no servers)
npm run test:all       # results + exams + AI + platform, each on a clean store
```

`test:ai` needs no vendor key: it starts a stub OpenAI-compatible server, saves it
as a `custom` provider through the admin API, checks the routing call, the probe,
JSON and streamed answers, then disconnects it.

`test:all` needs the web server on :12000 and Chromium, and clears
`server/data/` before each suite.

## 7. Deployment

```bash
docker compose up --build     # web on :12000, API on :8787
```

The runtime image installs `python3-sympy`. For Kubernetes, apply
`deploy/k8s.yaml` after creating `rakini-config`, `rakini-secrets` and the
`rakini-data` volume claim. Move `server/data` to the SQL schema in
`docs/DATABASE.sql` before running more than one replica.

## 8. Storage modes

The AI store keeps the same API in every mode; only persistence changes.

| Mode | How to select | Use it for |
| --- | --- | --- |
| `json` (default) | nothing, or `AI_STORE=json` | single-process demos; file at `server/data/ai/store.json` |
| `pglite` | `AI_STORE=pglite` and `PGLITE_DIR=./.data/pglite` | tests, offline installs, a single node without a database server |
| `postgres` | `AI_STORE=postgres` and `DATABASE_URL=postgres://…` | shared deployments and more than one replica |

Optional: `DATABASE_SSL=true` for managed Postgres, `DATABASE_POOL_SIZE` for the pool
size (default 5). The schema in `db/schema.sql` is applied automatically on first use;
`ai_schema_migrations` records the migration that ran.

Import an existing JSON store (safe to re-run — the database converges to the file):

```bash
DATABASE_URL=postgres://user:pass@host/db npm run migrate:store
# or, without a server:
AI_STORE=pglite PGLITE_DIR=./.data/pglite npm run migrate:store
```

## 9. Phase 2 tests

```bash
npm run test:ai:unit   # routing, adaptive rules, tools, units, code sandbox, diagrams
npm run test:ai:db     # schema, round trip, change detection, JSON import (PGlite)
npm run test:ai        # API and browser end-to-end, needs :8787 and :12000
npm run test:all       # results + exams + AI + platform suites
```

`test:ai:db` needs no database server: it runs PGlite in a temporary directory.
