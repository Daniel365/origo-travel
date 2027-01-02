/**
 * 幂等迁移：创建 app_user_identity 关联表、回填微信绑定、建立昵称不区分大小写部分唯一索引。
 * 运行：pnpm ts-node -r tsconfig-paths/register --project tsconfig.json scripts/migrateAuthIdentity.ts
 */
import 'reflect-metadata';
import { envFiles } from '@travel/middleground';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { DatabaseConfig } from '@travel/middleground';

async function main() {
  envFiles()
    .filter((file) => existsSync(file))
    .forEach((file) => process.loadEnvFile(file));

  const dataSource = new DataSource(DatabaseConfig.options({ synchronize: false }));
  await dataSource.initialize();
  try {
    const sql = readFileSync(
      join(__dirname, 'sql', 'auth-identity-2027.sql'),
      'utf8',
    );
    await dataSource.query(sql);

    // 若历史存在重名昵称，仅保留最小 id 的原名，其余追加短后缀后再建唯一索引。
    await dataSource.query(`
      WITH ranked AS (
        SELECT id, nickname,
               ROW_NUMBER() OVER (PARTITION BY LOWER(nickname) ORDER BY created_at, id) AS rn
        FROM app_user
        WHERE nickname IS NOT NULL AND nickname <> ''
      )
      UPDATE app_user u
      SET nickname = LEFT(u.nickname, 26) || '_' || substr(md5(u.id::text), 1, 5)
      FROM ranked r
      WHERE u.id = r.id AND r.rn > 1;
    `);

    await dataSource.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_app_user_nickname_ci"
      ON app_user (LOWER(nickname))
      WHERE nickname IS NOT NULL AND nickname <> '';
    `);

    const counts = await dataSource.query(`
      SELECT
        (SELECT COUNT(*) FROM app_user) AS users,
        (SELECT COUNT(*) FROM app_user_identity) AS identities,
        (SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'UQ_app_user_nickname_ci') AS nickname_index
    `);
    console.log('[migrateAuthIdentity] ok', counts[0]);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err) => {
  console.error('[migrateAuthIdentity] failed', err);
  process.exit(1);
});
