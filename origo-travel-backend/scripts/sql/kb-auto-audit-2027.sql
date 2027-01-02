-- 知识库自动审核（默认纯规则 rule_only）报告列与默认热配配置
ALTER TABLE destination_kb_audit ADD COLUMN IF NOT EXISTS auto_audit jsonb;
CREATE INDEX IF NOT EXISTS idx_kb_audit_auto_mode ON destination_kb_audit (audit_status);

INSERT INTO common_system_config (id, created_at, updated_at, key, name, description, type, value, status)
SELECT gen_random_uuid(), now(), now(), 'kb_auto_audit_config', '知识库自动审核配置',
       'mode: off/rule_only/rule_ai（默认 rule_only 纯规则）；新建国家自动建档保持停用且签证为空',
       'json',
       '{"mode":"rule_only","autoAfterCollect":true,"autoApproveExisting":true,"autoApproveNewDestination":true,"autoApproveThreshold":0.85}',
       1
WHERE NOT EXISTS (SELECT 1 FROM common_system_config WHERE key = 'kb_auto_audit_config');
