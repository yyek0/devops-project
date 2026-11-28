BEGIN;
SET LOCAL lock_timeout = '5s';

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

COMMIT;
