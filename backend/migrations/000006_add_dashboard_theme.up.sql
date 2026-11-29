ALTER TABLE users
    ADD COLUMN dashboard_theme TEXT NOT NULL DEFAULT 'light'
    CHECK (dashboard_theme IN ('light', 'dark'));
