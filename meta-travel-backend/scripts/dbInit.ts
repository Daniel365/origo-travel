/**
 * Development database bootstrap: creates the tables, then seeds the console admin, the
 * Malaysia knowledge base and the membership catalog. Existing rows are left untouched
 * (operator edits are never overwritten), so it is safe to re-run.
 */
import 'reflect-metadata';
import { ConsoleRole } from '@travel/core';
import {
  assertEnv,
  ConsoleUser,
  DatabaseConfig,
  DEFAULT_MEMBERSHIP_BENEFITS,
  Destination,
  envFiles,
  MembershipBenefit,
  MembershipPlan,
  PasswordService,
  SiteConfig,
  SiteConfigTranslation,
} from '@travel/middleground';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';

async function main() {
  // Earlier files win, matching ConfigModule in the apps.
  envFiles()
    .filter((file) => existsSync(file))
    .forEach((file) => process.loadEnvFile(file));
  if (process.env.NODE_ENV === 'production') {
    throw new Error('db:init synchronizes the schema and must not run against production');
  }
  assertEnv({ keys: ['CONSOLE_SEED_ADMIN_PASSWORD'] });

  const dataSource = new DataSource(DatabaseConfig.options({ synchronize: true }));
  await dataSource.initialize();
  try {
    await seedAdmin({ dataSource });
    await seedDestination({ dataSource });
    await seedMembership({ dataSource });
    await seedSiteConfig({ dataSource });
  } finally {
    await dataSource.destroy();
  }
}

async function seedAdmin({ dataSource }: { dataSource: DataSource }) {
  const repo = dataSource.getRepository(ConsoleUser);
  if (await repo.existsBy({ username: 'admin' })) {
    console.log('console admin already exists');
    return;
  }
  const passwordHash = await new PasswordService().hash({
    plain: process.env.CONSOLE_SEED_ADMIN_PASSWORD,
  });
  await repo.save(repo.create({ username: 'admin', passwordHash, role: ConsoleRole.admin }));
  console.log('console admin created (username: admin, password: CONSOLE_SEED_ADMIN_PASSWORD)');
}

async function seedDestination({ dataSource }: { dataSource: DataSource }) {
  const repo = dataSource.getRepository(Destination);
  const seed = JSON.parse(
    readFileSync(join(__dirname, 'seed', 'malaysia.json'), 'utf8'),
  ) as Destination;
  if (await repo.existsBy({ code: seed.code })) {
    console.log(`destination ${seed.code} already exists`);
    return;
  }
  await repo.save(repo.create(seed));
  console.log(`destination ${seed.code} seeded`);
}

async function seedMembership({ dataSource }: { dataSource: DataSource }) {
  const plans = dataSource.getRepository(MembershipPlan);
  const freeLimit = Number(process.env.FREE_DAILY_GENERATE_LIMIT || 3);
  const memberLimit = Number(process.env.MEMBER_DAILY_GENERATE_LIMIT || 50);
  const planSeeds: Partial<MembershipPlan>[] = [
    {
      code: 'free',
      name: '免费版',
      tagline: '',
      description: '',
      priceCny: 0,
      originalPriceCny: 0,
      periodDays: 0,
      dailyGenerateLimit: freeLimit,
      sortOrder: 0,
      isDefault: false,
      enabled: true,
    },
    {
      code: 'member',
      name: '会员',
      tagline: '把每一次出发，排得更从容。',
      description: '',
      priceCny: 99,
      originalPriceCny: 129,
      periodDays: 30,
      dailyGenerateLimit: memberLimit,
      sortOrder: 1,
      isDefault: true,
      enabled: true,
    },
  ];
  for (const seed of planSeeds) {
    if (await plans.existsBy({ code: seed.code })) {
      console.log(`membership plan ${seed.code} already exists`);
      continue;
    }
    await plans.save(plans.create(seed));
    console.log(`membership plan ${seed.code} seeded`);
  }

  const benefits = dataSource.getRepository(MembershipBenefit);
  let seeded = 0;
  for (const seed of DEFAULT_MEMBERSHIP_BENEFITS) {
    if (await benefits.existsBy({ code: seed.code })) {
      continue;
    }
    await benefits.save(benefits.create(seed));
    seeded += 1;
  }
  console.log(`membership benefits seeded: ${seeded}, skipped: ${DEFAULT_MEMBERSHIP_BENEFITS.length - seeded}`);
}

async function seedSiteConfig({ dataSource }: { dataSource: DataSource }) {
  const configs = dataSource.getRepository(SiteConfig);
  if (await configs.existsBy({ code: 'main' })) {
    console.log('site config already exists');
    return;
  }
  const config = await configs.save(
    configs.create({
      code: 'main',
      nameEn: 'MetaTravel',
      showPlatforms: ['app', 'console'],
    }),
  );
  const translations = dataSource.getRepository(SiteConfigTranslation);
  const rows: Array<{ language: string; title: string }> = [
    { language: 'zh-Hans', title: '沅弈游' },
    { language: 'zh-Hant', title: '沅弈遊' },
    { language: 'en', title: 'MetaTravel' },
  ];
  for (const row of rows) {
    await translations.save(
      translations.create({
        siteConfigId: config.id,
        language: row.language as SiteConfigTranslation['language'],
        title: row.title,
        slogan: 'The art of wandering',
        footerCopyright: '',
      }),
    );
  }
  console.log('site config seeded: 沅弈游 / MetaTravel');
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
