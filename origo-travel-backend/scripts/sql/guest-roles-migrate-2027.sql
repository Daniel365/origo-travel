-- 2027-01 访客、C 端角色与来源溯源字段迁移（需求 1 & 5，配合 rename-tables-2027.sql 执行）
-- 幂等：全部使用 IF NOT EXISTS / IF EXISTS，可重复执行。
BEGIN;

-- 1) 新表：app_role（内置 GUEST 角色先行写入，保证外键与默认值一致）
CREATE TABLE IF NOT EXISTS public.app_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  code varchar(64) NOT NULL UNIQUE,
  name varchar(64) NOT NULL,
  description varchar(255) NOT NULL DEFAULT '',
  type varchar(16) NOT NULL DEFAULT 'normal',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(16) NOT NULL DEFAULT 'active',
  built_in boolean NOT NULL DEFAULT false
);

INSERT INTO public.app_role (code, name, description, type, permissions, status, built_in)
VALUES ('GUEST', '访客', '系统内置临时访客角色，不可分配给用户账号', 'guest', '["trip:guest-trial"]'::jsonb, 'active', true)
ON CONFLICT (code) DO NOTHING;

-- 2) 新表：app_guest
CREATE TABLE IF NOT EXISTS public.app_guest (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  nickname varchar(64) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'active',
  role_id uuid NULL,
  role_code varchar(64) NOT NULL DEFAULT 'GUEST',
  device_id_hash varchar(64) NOT NULL,
  language varchar(16) NULL,
  source varchar(64) NULL,
  first_ip varchar(64) NULL,
  last_ip varchar(64) NULL,
  user_agent varchar(512) NULL,
  last_active_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  trial_used_count int NOT NULL DEFAULT 0,
  bound_user_id uuid NULL,
  bound_at timestamptz NULL
);
CREATE INDEX IF NOT EXISTS "IDX_app_guest_status" ON public.app_guest (status);
CREATE INDEX IF NOT EXISTS "IDX_app_guest_device_id_hash" ON public.app_guest (device_id_hash);
CREATE INDEX IF NOT EXISTS "IDX_app_guest_expires_at" ON public.app_guest (expires_at);
CREATE INDEX IF NOT EXISTS "IDX_app_guest_bound_user_id" ON public.app_guest (bound_user_id);

-- 3) 新表：app_user_role_log
CREATE TABLE IF NOT EXISTS public.app_user_role_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL,
  old_role_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  new_role_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  operator_id uuid NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_app_user_role_log_user_id" ON public.app_user_role_log (user_id);

-- 4) app_user / trip_itinerary 关联字段
ALTER TABLE IF EXISTS public.app_user ADD COLUMN IF NOT EXISTS role_ids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS public.trip_itinerary ADD COLUMN IF NOT EXISTS guest_id uuid NULL;
CREATE INDEX IF NOT EXISTS "IDX_trip_itinerary_guest_id" ON public.trip_itinerary (guest_id);

-- 5) 目的地知识库来源溯源与景点补充字段（需求 5）
ALTER TABLE IF EXISTS public.destination_country ADD COLUMN IF NOT EXISTS source_meta jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE IF EXISTS public.destination_attraction ADD COLUMN IF NOT EXISTS lat double precision NULL;
ALTER TABLE IF EXISTS public.destination_attraction ADD COLUMN IF NOT EXISTS lng double precision NULL;
ALTER TABLE IF EXISTS public.destination_attraction ADD COLUMN IF NOT EXISTS opening_hours varchar(255) NOT NULL DEFAULT '';
ALTER TABLE IF EXISTS public.destination_attraction ADD COLUMN IF NOT EXISTS source_url varchar(512) NOT NULL DEFAULT '';
ALTER TABLE IF EXISTS public.destination_attraction ADD COLUMN IF NOT EXISTS source_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMIT;
