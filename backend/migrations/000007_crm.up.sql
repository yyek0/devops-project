ALTER TABLE leads ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new';

ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS utm_source TEXT,
    ADD COLUMN IF NOT EXISTS utm_medium TEXT,
    ADD COLUMN IF NOT EXISTS utm_campaign TEXT,
    ADD COLUMN IF NOT EXISTS utm_content TEXT,
    ADD COLUMN IF NOT EXISTS utm_term TEXT,
    ADD COLUMN IF NOT EXISTS yclid TEXT,
    ADD COLUMN IF NOT EXISTS referrer TEXT,
    ADD COLUMN IF NOT EXISTS landing_page TEXT;

ALTER TABLE leads ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS lead_comments (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lead_events (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lead_comments_lead_id_id_idx ON lead_comments (lead_id, id);
CREATE INDEX IF NOT EXISTS lead_events_lead_id_id_idx ON lead_events (lead_id, id);

ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_at TIMESTAMP;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE invite_codes ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP;

UPDATE invite_codes SET expires_at = created_at + INTERVAL '7 days' WHERE expires_at IS NULL;

CREATE TABLE IF NOT EXISTS ai_providers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    base_url TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL,
    model VARCHAR(200) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (NOT is_default OR is_active)
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_providers_one_default ON ai_providers (is_default) WHERE is_default;

CREATE TABLE IF NOT EXISTS ai_prompts (
    id SERIAL PRIMARY KEY,
    task_key VARCHAR(32) NOT NULL CHECK (task_key IN ('avito_message', 'call_summary', 'vk_reply', 'lead_analysis')),
    version INTEGER NOT NULL CHECK (version > 0),
    text TEXT NOT NULL,
    is_active BOOLEAN NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (task_key, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_prompts_one_active ON ai_prompts (task_key) WHERE is_active;

CREATE TABLE IF NOT EXISTS ai_logs (
    id SERIAL PRIMARY KEY,
    provider_id INTEGER REFERENCES ai_providers(id) ON DELETE SET NULL,
    task_key VARCHAR(32) NOT NULL,
    model VARCHAR(200) NOT NULL,
    prompt_tokens BIGINT,
    completion_tokens BIGINT,
    duration_ms BIGINT NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('success', 'error')),
    error TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_logs_provider_id_idx ON ai_logs (provider_id);
