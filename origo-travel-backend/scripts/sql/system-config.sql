-- common_system_config: email_config / email_verification (seed values, idempotent)
-- Values are managed at runtime via console /system-config; SMTP pass is masked.
INSERT INTO common_system_config (id, key, name, description, type, value, status, extra, created_at, updated_at)
VALUES
  (
    gen_random_uuid(), 'email_config', '邮件发送配置',
    'SMTP 邮箱配置；provider 选 local 时仅本地打印验证码，不发信',
    'json',
    '{"provider":"local","smtp_host":"","smtp_port":465,"smtp_secure":true,"smtp_user":"","smtp_pass":"","from_name":"沅弈游 OrigoTravel"}',
    'enabled', NULL, NOW(), NOW()
  ),
  (
    gen_random_uuid(), 'email_verification', '邮箱验证码配置',
    '控制各场景是否需要邮箱验证码；布尔值 true/false',
    'json',
    '{"register":false,"reset_password":true,"bind_email":true,"login":false,"codeLength":6,"codeTtlSeconds":300,"sendIntervalSeconds":60,"maxSendsPerHour":10,"maxVerifyAttempts":5}',
    'enabled', NULL, NOW(), NOW()
  )
ON CONFLICT (key) DO NOTHING;

-- Optional: bind an email to the seeded console admin (replace placeholder before running)
-- UPDATE console_user SET email = 'ADMIN_EMAIL', email_verified_at = NOW() WHERE username = 'admin' AND email IS NULL;
