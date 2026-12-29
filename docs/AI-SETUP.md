# Running the AI teacher

The AI teacher runs in two modes. Both are fully functional; the difference is
breadth, not correctness.

| Mode | Requires | Answers come from | Breadth |
| --- | --- | --- | --- |
| Verified notes (default) | nothing | 24 curated entries, SymPy, your uploaded documents | The curated topics plus whatever you upload |
| Model connected | an API key | the same evidence, written out by a language model | Any subject the agents cover |

## 1. Start it

```bash
npm ci
npm run setup:ocr        # only needed for handwriting OCR in the exam module
pip install sympy        # enables the symbolic verifier (already installed in Docker)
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

Any OpenAI-compatible chat-completions endpoint works (OpenAI, Azure OpenAI,
OpenRouter, Together, Groq, vLLM, Ollama's OpenAI shim, an in-house gateway).

```bash
# .env
AI_PROVIDER=openai
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
AI_EMBEDDING_MODEL=text-embedding-3-small
```

Restart the API. `GET /api/ai/status` now reports `configured: true` and the model
name, and answers stream from the model with the same evidence, checks and
citations attached.

Self-hosted example (Ollama):

```bash
AI_PROVIDER=openai
AI_BASE_URL=http://localhost:11434/v1
AI_API_KEY=ollama
AI_MODEL=llama3.1:8b
```

If the provider fails or times out, the request falls back to the verified-notes
answer and the reply says the model could not be reached. Students never see a
bare error page.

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
npm run test:ai     # routing, maths, citations, quizzes, access control, UI
npm run test:all    # results + exams + AI + platform, each on a clean store
```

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
