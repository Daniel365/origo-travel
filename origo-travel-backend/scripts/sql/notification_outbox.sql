-- 通知事务性 outbox（与 libs/middleground/src/entities/notificationOutbox.entity.ts 对齐）
-- 本地开发库也可通过 `pnpm db:init`（synchronize）自动建表；生产库请显式执行本脚本。
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS notification_outbox (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  topic varchar(32) NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key varchar(160),
  status varchar(16) NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  locked_by varchar(64),
  last_error varchar(500),
  completed_at timestamptz,
  CONSTRAINT "PK_notification_outbox" PRIMARY KEY (id),
  CONSTRAINT "UQ_notification_outbox_dedupe_key" UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS "IDX_notification_outbox_status_available"
  ON notification_outbox (status, available_at);

-- 死信排查：select * from notification_outbox where status = 'dead' order by created_at desc;
