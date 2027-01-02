-- 目的地知识库自动抓取审核表（参考 shen-quan app_user_profile_audit）
-- 幂等，可重复执行
BEGIN;

CREATE TABLE IF NOT EXISTS destination_kb_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  destination_id uuid NULL,
  destination_code varchar(64) NOT NULL,
  destination_name varchar(128) NOT NULL,
  audit_status varchar(20) NOT NULL DEFAULT 'pending_review',
  version integer NOT NULL DEFAULT 1,
  trigger_type varchar(20) NOT NULL DEFAULT 'manual',
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_selections jsonb NULL,
  apply_result jsonb NULL,
  audit_by_id uuid NULL,
  audit_by_name varchar(64) NULL,
  audit_time timestamptz NULL,
  reject_reason varchar(500) NULL,
  audit_remark text NULL
);

CREATE INDEX IF NOT EXISTS idx_kb_audit_destination_id ON destination_kb_audit (destination_id);
CREATE INDEX IF NOT EXISTS idx_kb_audit_destination_code ON destination_kb_audit (destination_code);
CREATE INDEX IF NOT EXISTS idx_kb_audit_status ON destination_kb_audit (audit_status);
CREATE INDEX IF NOT EXISTS idx_kb_audit_dest_status ON destination_kb_audit (destination_id, audit_status);
CREATE INDEX IF NOT EXISTS idx_kb_audit_status_created ON destination_kb_audit (audit_status, created_at DESC);

COMMIT;
