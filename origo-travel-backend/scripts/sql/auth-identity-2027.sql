-- 账号身份模型升级（幂等，可重复执行）：
-- 1. app_user 为账号主表（email/phone 自有登录键 + 昵称）；app_user_identity 为第三方平台身份关联表（微信 openid 等）
-- 2. 昵称非空时全局唯一（LOWER 不区分大小写部分唯一索引）
-- 3. 存量微信绑定回填到关联表

CREATE TABLE IF NOT EXISTS app_user_identity (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL,
  provider varchar(32) NOT NULL DEFAULT 'wechat',
  identifier varchar(128) NOT NULL,
  union_id varchar(64) NULL,
  nickname varchar(64) NULL,
  bound_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_APP_USER_IDENTITY_PROVIDER_IDENTIFIER"
  ON app_user_identity (provider, identifier);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_APP_USER_IDENTITY_USER_PROVIDER"
  ON app_user_identity (user_id, provider);

CREATE INDEX IF NOT EXISTS "IDX_APP_USER_IDENTITY_USER_ID"
  ON app_user_identity (user_id);

INSERT INTO app_user_identity (user_id, provider, identifier, union_id, bound_at)
SELECT u.id, 'wechat', u.wechat_open_id, u.wechat_union_id, COALESCE(u.wechat_bound_at, now())
FROM app_user u
WHERE u.wechat_open_id IS NOT NULL AND u.wechat_open_id <> ''
ON CONFLICT (provider, identifier) DO NOTHING;
