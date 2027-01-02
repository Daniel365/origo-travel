-- 知识库审核单支持「新建目的地」抓取审核类型（区别于已有目的地校对）
ALTER TABLE "destination_kb_audit"
  ADD COLUMN IF NOT EXISTS "target_type" varchar(32) NOT NULL DEFAULT 'existing_destination';

CREATE INDEX IF NOT EXISTS "IDX_destination_kb_audit_target_type"
  ON "destination_kb_audit" ("target_type");
