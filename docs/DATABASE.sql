-- Production schema for the Rakini AI teacher (MySQL 8).
-- The JSON store used by the prototype maps onto these tables one-to-one.

CREATE TABLE institutions (
  id            VARCHAR(64)  PRIMARY KEY,
  name          VARCHAR(160) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
  id            VARCHAR(64)  PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  role          ENUM('admin','teacher','student') NOT NULL,
  name          VARCHAR(160) NOT NULL,
  email         VARCHAR(190),
  level         ENUM('school','senior-school','undergraduate','postgraduate','professional') DEFAULT 'school',
  language      CHAR(2)      NOT NULL DEFAULT 'en',
  goals         VARCHAR(500),
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (institution_id, email),
  CONSTRAINT fk_users_institution FOREIGN KEY (institution_id) REFERENCES institutions (id) ON DELETE CASCADE
);

CREATE TABLE conversations (
  id            CHAR(36)     PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64)  NOT NULL,
  title         VARCHAR(200) NOT NULL,
  subject       VARCHAR(40),
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_conversations_owner (institution_id, user_id, updated_at),
  CONSTRAINT fk_conversations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE messages (
  id              CHAR(36)    PRIMARY KEY,
  conversation_id CHAR(36)    NOT NULL,
  role            ENUM('user','assistant') NOT NULL,
  content         MEDIUMTEXT  NOT NULL,
  meta            JSON,
  created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_messages_conversation (conversation_id, created_at),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
);

CREATE TABLE documents (
  id            CHAR(36)     PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64)  NOT NULL,
  title         VARCHAR(200) NOT NULL,
  source_type   ENUM('text','pdf','markdown','csv') NOT NULL DEFAULT 'text',
  shared        BOOLEAN      NOT NULL DEFAULT FALSE,
  page_count    INT          NOT NULL DEFAULT 0,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_documents_owner (institution_id, user_id, created_at),
  CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE document_chunks (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  document_id   CHAR(36)     NOT NULL,
  page_number   INT          NOT NULL,
  chunk_index   INT          NOT NULL,
  text          TEXT         NOT NULL,
  terms         JSON         NOT NULL,
  embedding     JSON         NOT NULL,
  vector_source ENUM('local','provider') NOT NULL DEFAULT 'local',
  KEY idx_chunks_document (document_id, chunk_index),
  CONSTRAINT fk_chunks_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE CASCADE
);

CREATE TABLE quizzes (
  id            CHAR(36)     PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64)  NOT NULL,
  subject       VARCHAR(40)  NOT NULL,
  status        ENUM('open','graded') NOT NULL DEFAULT 'open',
  score         INT,
  total         INT,
  percentage    DECIMAL(5,1),
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  graded_at     TIMESTAMP    NULL,
  KEY idx_quizzes_owner (institution_id, user_id, created_at),
  CONSTRAINT fk_quizzes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE quiz_items (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quiz_id       CHAR(36)     NOT NULL,
  item_key      VARCHAR(64)  NOT NULL,
  prompt        TEXT         NOT NULL,
  options       JSON         NOT NULL,
  subject       VARCHAR(40)  NOT NULL,
  topic         VARCHAR(60)  NOT NULL,
  given_answer  VARCHAR(200),
  expected      VARCHAR(200),
  correct       BOOLEAN,
  awarded       BOOLEAN,
  override_note VARCHAR(300),
  explanation   TEXT,
  KEY idx_quiz_items_quiz (quiz_id),
  CONSTRAINT fk_quiz_items_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes (id) ON DELETE CASCADE
);

CREATE TABLE progress_events (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64)  NOT NULL,
  subject       VARCHAR(40)  NOT NULL,
  topic         VARCHAR(60)  NOT NULL,
  correct       TINYINT      NOT NULL,
  total         TINYINT      NOT NULL DEFAULT 1,
  kind          ENUM('quiz','chat','manual') NOT NULL DEFAULT 'quiz',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_progress_owner (institution_id, user_id, created_at),
  KEY idx_progress_topic (user_id, subject, topic),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE ai_audit (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id       VARCHAR(64),
  action        VARCHAR(60)  NOT NULL,
  subject       VARCHAR(40),
  provider      VARCHAR(40),
  model         VARCHAR(80),
  verified      BOOLEAN,
  confidence    DECIMAL(4,2),
  detail        JSON,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_owner (institution_id, created_at)
);
