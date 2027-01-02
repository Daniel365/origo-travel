-- 角色/套餐附赠角色 + 访客防薅与注册风控字段迁移（幂等，可重复执行）
BEGIN;

ALTER TABLE app_guest ADD COLUMN IF NOT EXISTS fingerprint_hash varchar(64);
ALTER TABLE app_guest ADD COLUMN IF NOT EXISTS device_id_hashes jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS "IDX_app_guest_fingerprint_hash" ON app_guest (fingerprint_hash);
UPDATE app_guest SET device_id_hashes = jsonb_build_array(device_id_hash)
WHERE (device_id_hashes IS NULL OR device_id_hashes = '[]'::jsonb) AND device_id_hash IS NOT NULL;

ALTER TABLE app_user ADD COLUMN IF NOT EXISTS register_ip varchar(64);
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS register_device_hash varchar(64);
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS risk_flag varchar(16) NOT NULL DEFAULT 'normal';

ALTER TABLE membership_plan ADD COLUMN IF NOT EXISTS grant_role_code varchar(64);

-- 内置 GUEST / USER 双角色与默认权限
INSERT INTO app_role (id, code, name, description, type, permissions, status, built_in, created_at, updated_at)
SELECT gen_random_uuid(), 'GUEST', '访客（免费体验）', '未登录访客角色：浏览公开内容、体验免费生成、查看自己的行程', 'guest',
       '["content:read","trip:generate","trip:read-own"]'::jsonb, 'active', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM app_role WHERE code = 'GUEST');

INSERT INTO app_role (id, code, name, description, type, permissions, status, built_in, created_at, updated_at)
SELECT gen_random_uuid(), 'USER', '注册用户', '正式注册用户基础角色（含免费版与会员）；配额差异由会员规格决定', 'normal',
       '["content:read","trip:generate","trip:read-own","trip:manage","circle:write","circle:comment","circle:interact","circle:upload","member:purchase"]'::jsonb,
       'active', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM app_role WHERE code = 'USER');

UPDATE app_role
SET name = '访客（免费体验）', built_in = true,
    permissions = CASE WHEN permissions IS NULL OR permissions = '[]'::jsonb OR permissions = '["trip:guest-trial"]'::jsonb
                       THEN '["content:read","trip:generate","trip:read-own"]'::jsonb ELSE permissions END,
    updated_at = now()
WHERE code = 'GUEST';

UPDATE app_role
SET name = CASE WHEN name = 'USER' THEN '注册用户' ELSE name END, built_in = true,
    permissions = CASE WHEN permissions IS NULL OR permissions = '[]'::jsonb
                       THEN '["content:read","trip:generate","trip:read-own","trip:manage","circle:write","circle:comment","circle:interact","circle:upload","member:purchase"]'::jsonb
                       ELSE permissions END,
    updated_at = now()
WHERE code = 'USER';

-- 存量正式用户回填 USER 基础角色（未含 USER 角色 id 时并入）
UPDATE app_user u
SET role_ids = u.role_ids || jsonb_build_array(r.id::text)
FROM app_role r
WHERE r.code = 'USER'
  AND (u.role_ids IS NULL OR NOT (u.role_ids @> jsonb_build_array(r.id::text)));

COMMIT;
