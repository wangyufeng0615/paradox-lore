-- Expand suggestions table to track GitHub PR metadata and structured credit preferences.
ALTER TABLE suggestions ADD COLUMN original_text TEXT NOT NULL DEFAULT '';
ALTER TABLE suggestions ADD COLUMN sources_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE suggestions ADD COLUMN credit_consent INTEGER NOT NULL DEFAULT 1;
ALTER TABLE suggestions ADD COLUMN credit_platform TEXT NOT NULL DEFAULT 'workshop';
ALTER TABLE suggestions ADD COLUMN credit_url TEXT NOT NULL DEFAULT '';
ALTER TABLE suggestions ADD COLUMN mod_id TEXT NOT NULL DEFAULT '';
ALTER TABLE suggestions ADD COLUMN pr_number INTEGER;
ALTER TABLE suggestions ADD COLUMN pr_url TEXT NOT NULL DEFAULT '';
ALTER TABLE suggestions ADD COLUMN pr_branch TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_suggestions_pr_number ON suggestions(pr_number);
