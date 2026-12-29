-- Rakini AI storage schema.
-- Each table keeps the full JSON record in `data` so a round trip through the
-- database is lossless, and promotes the columns the application filters on
-- (college, user, kind, timestamps) so reports do not scan JSON.
CREATE TABLE IF NOT EXISTS ai_documents (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text NOT NULL,
  kind text,
  created_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_documents_owner_idx ON ai_documents (college_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text NOT NULL,
  updated_at timestamptz,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_conversations_owner_idx ON ai_conversations (college_id, user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_profiles (
  college_id text NOT NULL,
  user_id text NOT NULL,
  updated_at timestamptz,
  data jsonb NOT NULL,
  PRIMARY KEY (college_id, user_id)
);

CREATE TABLE IF NOT EXISTS ai_progress (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text NOT NULL,
  subject text,
  topic text,
  correct integer,
  total integer,
  at timestamptz,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_progress_owner_idx ON ai_progress (college_id, user_id, at DESC);

CREATE TABLE IF NOT EXISTS ai_quizzes (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text NOT NULL,
  created_at timestamptz,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_quizzes_owner_idx ON ai_quizzes (college_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_teacher_items (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text NOT NULL,
  kind text NOT NULL,
  created_at timestamptz,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_teacher_items_owner_idx ON ai_teacher_items (college_id, user_id, kind, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_audit (
  id text PRIMARY KEY,
  college_id text NOT NULL,
  user_id text,
  action text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_audit_owner_idx ON ai_audit (college_id, at DESC);

CREATE TABLE IF NOT EXISTS ai_schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

-- Multilingual teaching columns. They are promoted out of `data` so a report can
-- group students by teaching language without parsing JSON. ADD COLUMN IF NOT
-- EXISTS keeps an existing database intact on upgrade.
ALTER TABLE ai_profiles ADD COLUMN IF NOT EXISTS preferred_language text;
ALTER TABLE ai_profiles ADD COLUMN IF NOT EXISTS voice_language text;
ALTER TABLE ai_profiles ADD COLUMN IF NOT EXISTS language_proficiency text;
ALTER TABLE ai_profiles ADD COLUMN IF NOT EXISTS language_learning_preferences jsonb;
ALTER TABLE ai_conversations ADD COLUMN IF NOT EXISTS response_language text;
ALTER TABLE ai_quizzes ADD COLUMN IF NOT EXISTS language text;
CREATE INDEX IF NOT EXISTS ai_profiles_language_idx ON ai_profiles (preferred_language);
