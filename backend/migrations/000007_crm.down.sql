DROP TABLE ai_logs, ai_prompts, ai_providers, lead_events, lead_comments;
ALTER TABLE invite_codes DROP COLUMN expires_at;
ALTER TABLE users DROP COLUMN is_active;
ALTER TABLE leads DROP COLUMN status, DROP COLUMN pinned, DROP COLUMN consent_at,
    DROP COLUMN utm_source, DROP COLUMN utm_medium, DROP COLUMN utm_campaign,
    DROP COLUMN utm_content, DROP COLUMN utm_term, DROP COLUMN yclid,
    DROP COLUMN referrer, DROP COLUMN landing_page;
