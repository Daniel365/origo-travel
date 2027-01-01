-- 圈子自动审核字段（开发库 54320 / travel；生产执行前请备份）
ALTER TABLE circle_post
  ADD COLUMN IF NOT EXISTS review_method varchar(16) NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS risk_level varchar(16) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS risk_type varchar(32),
  ADD COLUMN IF NOT EXISTS matched_words jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS matched_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS audit_reason varchar(64),
  ADD COLUMN IF NOT EXISTS audited_at timestamptz;

ALTER TABLE circle_comment
  ADD COLUMN IF NOT EXISTS review_method varchar(16) NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS risk_level varchar(16) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS risk_type varchar(32),
  ADD COLUMN IF NOT EXISTS matched_words jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS matched_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS audit_reason varchar(64),
  ADD COLUMN IF NOT EXISTS audited_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_circle_post_status_created ON circle_post (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_circle_comment_status_created ON circle_comment (status, created_at DESC);
