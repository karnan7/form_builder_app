-- Order matters: sessions, password_resets, forms and responses all carry
-- foreign keys into tables declared above them.

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  email         text NOT NULL,
  password_hash text NOT NULL,
  avatar_color  text NOT NULL DEFAULT '#0c8b7c',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family      uuid NOT NULL,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  rotated_at  timestamptz,
  revoked_at  timestamptz,
  user_agent  text,
  ip          text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE password_resets (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE forms (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title          text NOT NULL DEFAULT 'Untitled form',
  description    text NOT NULL DEFAULT '',
  theme          text NOT NULL DEFAULT 'modern',
  status         text NOT NULL DEFAULT 'draft',
  slug           text NOT NULL UNIQUE,
  questions      jsonb NOT NULL DEFAULT '[]'::jsonb,
  settings       jsonb NOT NULL DEFAULT '{}'::jsonb,
  views          integer NOT NULL DEFAULT 0,
  response_count integer NOT NULL DEFAULT 0,
  is_favorite    boolean NOT NULL DEFAULT false,
  is_archived    boolean NOT NULL DEFAULT false,
  published_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE responses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form            uuid NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  answers         jsonb NOT NULL DEFAULT '[]'::jsonb,
  completion_time integer NOT NULL DEFAULT 0,
  meta            jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at    timestamptz NOT NULL DEFAULT now()
);

-- Email is compared case-insensitively everywhere, so the uniqueness has to be
-- on lower(email) rather than the column.
CREATE UNIQUE INDEX uniq_users_email
  ON users (lower(email));

CREATE INDEX idx_forms_owner
  ON forms (owner, is_archived, updated_at DESC);

CREATE INDEX idx_responses_form
  ON responses (form, submitted_at DESC);

-- Revoking a family on reuse detection, and listing a user's devices.
CREATE INDEX idx_sessions_family
  ON sessions (family);

CREATE INDEX idx_sessions_user
  ON sessions (user_id, created_at DESC);

-- Sweeping rows whose refresh token has expired.
CREATE INDEX idx_sessions_expires_at
  ON sessions (expires_at);

CREATE INDEX idx_password_resets_user
  ON password_resets (user_id);
