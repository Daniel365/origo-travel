/**
 * Development database bootstrap: creates the tables, then seeds the console admin, the
 * Malaysia knowledge base and the membership catalog. Existing rows are left untouched
 * (operator edits are never overwritten), so it is safe to re-run.
 */
import 'reflect-metadata';
import { AccountStatus, ConsoleRole } from '@travel/core';
import {
  APP_GUEST_ROLE_CODE,
  AppRole,
  AppRoleType,
  assertEnv,
  AppUser,
  Attraction,
  CirclePost,
  CirclePostStatus,
  CirclePostType,
  ConsoleUser,
  DatabaseConfig,
  DEFAULT_MEMBERSHIP_BENEFITS,
  Destination,
  envFiles,
  MembershipBenefit,
  MembershipPlan,
  PasswordService,
  PromptTemplate,
  RecommendedRoute,
  SiteConfig,
  SiteConfigTranslation,
  SystemConfig,
  SystemConfigStatus,
  SystemConfigType,
} from '@travel/middleground';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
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
    await seedAppRoles({ dataSource });
    await seedDestination({ dataSource });
    await seedMembership({ dataSource });
    await seedSiteConfig({ dataSource });
    await seedAiConfig({ dataSource });
    await seedSystemConfig({ dataSource });
    await seedContent({ dataSource });
    await seedCircleDemo({ dataSource });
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
  await repo.save(repo.create({ username: 'admin', password_hash: passwordHash, role: ConsoleRole.admin }));
  console.log('console admin created (username: admin, password: CONSOLE_SEED_ADMIN_PASSWORD)');
  const email = process.env.CONSOLE_SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (email) {
    await repo.update({ username: 'admin' }, { email, email_verified_at: new Date() });
    console.log('console admin email seeded (CONSOLE_SEED_ADMIN_EMAIL)');
  }
}

async function seedAppRoles({ dataSource }: { dataSource: DataSource }) {
  const repo = dataSource.getRepository(AppRole);
  const specs = [
    {
      code: APP_GUEST_ROLE_CODE,
      name: '访客（免费体验）',
      description: '未登录访客角色：浏览公开内容、体验免费生成、查看自己的行程',
      type: AppRoleType.guest,
      permissions: ['content:read', 'trip:generate', 'trip:read-own'],
    },
    {
      code: 'USER',
      name: '注册用户',
      description: '正式注册用户基础角色；配额差异由会员规格决定',
      type: AppRoleType.normal,
      permissions: ['content:read', 'trip:generate', 'trip:read-own', 'trip:manage', 'circle:write', 'circle:comment', 'circle:interact', 'circle:upload', 'member:purchase'],
    },
  ];
  for (const spec of specs) {
    if (await repo.existsBy({ code: spec.code })) continue;
    await repo.save(repo.create({ ...spec, status: AccountStatus.active, built_in: true }));
    console.log(`app role ${spec.code} seeded`);
  }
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
  const { regionGroups: _legacyRegionGroups, geoRule, rainyMonths, budgetBase, ...rest } = seed as unknown as Record<string, any>;
  await repo.save(repo.create({
    ...(rest as Partial<Destination>),
    geo_rule: (geoRule as string) ?? '',
    rainy_months: (rainyMonths as number[]) ?? [],
    budget_base: (budgetBase as Destination['budget_base']) ?? { flightCny: 3000, spareCny: 1000 },
  }));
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
      price_cny: 0,
      original_price_cny: 0,
      period_days: 0,
      daily_generate_limit: freeLimit,
      sort_order: 0,
      is_default: false,
      enabled: true,
    },
    {
      code: 'member',
      name: '会员',
      tagline: '把每一次出发，排得更从容。',
      description: '',
      price_cny: 99,
      original_price_cny: 129,
      period_days: 30,
      daily_generate_limit: memberLimit,
      sort_order: 1,
      is_default: true,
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
      name_en: 'OrigoTravel',
      show_platforms: ['app', 'console'],
    }),
  );
  const translations = dataSource.getRepository(SiteConfigTranslation);
  const rows: Array<{ language: string; title: string }> = [
    { language: 'zh-Hans', title: '沅弈游' },
    { language: 'zh-Hant', title: '沅弈遊' },
    { language: 'en', title: 'OrigoTravel' },
  ];
  for (const row of rows) {
    await translations.save(
      translations.create({
        site_config_id: config.id,
        language: row.language as SiteConfigTranslation['language'],
        title: row.title,
        slogan: 'The art of wandering',
        footer_copyright: '',
      }),
    );
  }
  console.log('site config seeded: 沅弈游 / OrigoTravel');
}

async function seedAiConfig({ dataSource }: { dataSource: DataSource }) {
  const repo = dataSource.getRepository(SystemConfig);
  if (await repo.existsBy({ key: 'ai_config' })) {
    console.log('ai_config already exists');
    return;
  }
  await repo.save(
    repo.create({
      key: 'ai_config',
      name: 'AI 模型配置',
      description: '透传给 origo-travel-agent 的模型配置；provider=openai 需要填 api_key，本地默认 mock',
      type: SystemConfigType.json,
      value: JSON.stringify({
        provider: 'mock',
        api_key: '',
        api_base: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        timeout: 60,
        temperature: 0.4,
      }),
      status: SystemConfigStatus.enabled,
      extra: null,
    }),
  );
  console.log('ai_config seeded (provider=mock)');
}

async function seedSystemConfig({ dataSource }: { dataSource: DataSource }) {
  const repo = dataSource.getRepository(SystemConfig);
  const rows = [
    {
      key: 'email_config',
      name: '邮件发送配置',
      description: 'SMTP 邮箱配置；provider 选 local 时仅本地打印验证码，不发信',
      value: {
        provider: process.env.EMAIL_PROVIDER || 'local',
        smtp_host: process.env.SMTP_HOST || '',
        smtp_port: Number(process.env.SMTP_PORT || 465),
        smtp_secure: process.env.SMTP_SECURE !== 'false',
        smtp_user: process.env.SMTP_USER || '',
        smtp_pass: process.env.SMTP_PASS || '',
        from_name: process.env.SMTP_FROM_NAME || '沅弈游 OrigoTravel',
      },
    },
    {
      key: 'email_verification',
      name: '邮箱验证码配置',
      description: '控制各场景是否需要邮箱验证码；布尔值 true/false',
      value: {
        register: process.env.EMAIL_VERIFICATION_REGISTER === 'true',
        reset_password: true,
        bind_email: true,
        login: false,
        codeLength: 6,
        codeTtlSeconds: 300,
        sendIntervalSeconds: 60,
        maxSendsPerHour: 10,
        maxVerifyAttempts: 5,
      },
    },
  ];
  for (const row of rows) {
    if (await repo.existsBy({ key: row.key })) {
      console.log(`${row.key} already exists`);
      continue;
    }
    await repo.save(
      repo.create({
        key: row.key,
        name: row.name,
        description: row.description,
        type: SystemConfigType.json,
        value: JSON.stringify(row.value),
        status: SystemConfigStatus.enabled,
        extra: null,
      }),
    );
    console.log(`${row.key} seeded`);
  }
}

async function seedContent({ dataSource }: { dataSource: DataSource }) {
  const routes = dataSource.getRepository(RecommendedRoute);
  const routeSeeds: Partial<RecommendedRoute>[] = [
    {
      code: 'my-classic-5d',
      destination_code: 'malaysia',
      title: '吉隆坡 · 马六甲 · 槟城 5 日经典线',
      subtitle: '城市、世界遗产与南洋美食一次收齐',
      days: 5,
      theme: '经典首访',
      cities: ['吉隆坡', '马六甲', '槟城'],
      highlights: ['双子塔夜景', '马六甲海峡', '乔治市壁画'],
      cover_url: '/static/nocturne/street.jpg',
      prompt_code: 'my-first-trip',
      sort_order: 0,
    },
    {
      code: 'my-island-6d',
      destination_code: 'malaysia',
      title: '兰卡威 · 槟城海岛慢游 6 日',
      subtitle: '红树林、天空之桥与海边落日',
      days: 6,
      theme: '海岛度假',
      cities: ['兰卡威', '槟城'],
      highlights: ['天空之桥', '珍南海滩', '娘惹菜'],
      cover_url: '/static/nocturne/cenang.jpg',
      sort_order: 1,
    },
    {
      code: 'my-food-4d',
      destination_code: 'malaysia',
      title: '槟城 · 怡保美食寻味 4 日',
      subtitle: '从街头粿条到老宅咖啡，按胃口排行程',
      days: 4,
      theme: '美食主题',
      cities: ['槟城', '怡保'],
      highlights: ['汕头街夜市', '壁画街', '白咖啡'],
      cover_url: '/static/nocturne/gurney.jpg',
      sort_order: 2,
    },
  ];
  for (const seed of routeSeeds) {
    if (await routes.existsBy({ code: seed.code })) continue;
    await routes.save(routes.create(seed));
  }

  const prompts = dataSource.getRepository(PromptTemplate);
  const promptSeeds: Partial<PromptTemplate>[] = [
    {
      code: 'my-first-trip',
      title: '第一次去马来西亚，5 天怎么排不赶？',
      content: '帮我规划一趟 5 天马来西亚行程，第一次去，想看双子塔和马六甲，也留半天吃小吃，节奏不要太赶。',
      destination_code: 'malaysia',
      route_code: 'my-classic-5d',
      tag: '首访经典',
      sort_order: 0,
    },
    {
      code: 'my-island-slow',
      title: '想躺平看海，别天天换酒店',
      content: '安排 6 天兰卡威海岛慢游，住同一家海边酒店，每天只排一个主景点，傍晚看落日。',
      destination_code: 'malaysia',
      route_code: 'my-island-6d',
      tag: '慢节奏',
      sort_order: 1,
    },
    {
      code: 'my-foodie',
      title: '纯吃货路线，把预算留给夜市',
      content: '按美食主题排 4 天槟城和怡保，列出每天必吃的小吃与夜市，交通尽量步行或短途打车。',
      destination_code: 'malaysia',
      route_code: 'my-food-4d',
      tag: '美食',
      sort_order: 2,
    },
    {
      code: 'my-family',
      title: '带爸妈出行，少走路多休息',
      content: '带父母 5 天马来西亚，安排电梯方便的酒店、午休时段和轻松景点，避开暴晒户外。',
      destination_code: 'malaysia',
      tag: '亲子长辈',
      sort_order: 3,
    },
  ];
  for (const seed of promptSeeds) {
    if (await prompts.existsBy({ code: seed.code })) continue;
    await prompts.save(prompts.create(seed));
  }

  const attractions = dataSource.getRepository(Attraction);
  const attractionSeeds: Partial<Attraction>[] = [
    { code: 'my-kl-towers', destination_code: 'malaysia', region_code: 'kl', name: '吉隆坡双子塔', category: '地标', summary: '夜景与空中走廊是吉隆坡最经典的开场。', recommended_min: 120, tags: ['夜景', '必打卡'], sort_order: 0 },
    { code: 'my-melaka', destination_code: 'malaysia', region_code: 'melaka', name: '马六甲历史城区', category: '世界遗产', summary: '荷兰红屋、鸡场街与海峡日落串成一条散步线。', recommended_min: 180, tags: ['人文', '世界遗产'], sort_order: 1 },
    { code: 'my-georgetown', destination_code: 'malaysia', region_code: 'penang', name: '槟城乔治市壁画街', category: '街区', summary: '老城壁画、骑楼与娘惹文化适合慢走半天。', recommended_min: 150, tags: ['壁画', '美食'], sort_order: 2 },
    { code: 'my-skybridge', destination_code: 'malaysia', region_code: 'langkawi', name: '兰卡威天空之桥', category: '自然景观', summary: '悬空于马西冈山之上，晴天可远眺安达曼海。', recommended_min: 120, tags: ['观景', '缆车'], sort_order: 3 },
    { code: 'my-cenang', destination_code: 'malaysia', region_code: 'langkawi', name: '珍南海滩', category: '海滩', summary: '傍晚看落日、吃海鲜，适合把一整天放慢。', recommended_min: 120, tags: ['落日', '海边'], sort_order: 4 },
    { code: 'my-batu', destination_code: 'malaysia', region_code: 'kl', name: '黑风洞', category: '地标', summary: '彩虹阶梯与石灰岩洞，建议清晨避开高温。', recommended_min: 90, tags: ['清晨', '摄影'], sort_order: 5 },
  ];
  for (const seed of attractionSeeds) {
    if (await attractions.existsBy({ code: seed.code })) continue;
    await attractions.save(attractions.create(seed));
  }
  console.log('content library seeded: routes / prompts / attractions');
}

async function seedCircleDemo({ dataSource }: { dataSource: DataSource }) {
  const users = dataSource.getRepository(AppUser);
  const posts = dataSource.getRepository(CirclePost);
  const demoEmail = 'demo-circle@origotravel.local';
  let author = await users.findOne({ where: { email: demoEmail } });
  if (!author) {
    // 演示账号不可登录：密码为随机 UUID，仅用于承载示例动态的作者身份。
    const passwordHash = await new PasswordService().hash({ plain: randomUUID() });
    author = await users.save(users.create({
      email: demoEmail,
      password_hash: passwordHash,
      nickname: '路上的风',
    }));
  }
  const seeds: Partial<CirclePost>[] = [
    {
      user_id: author.id,
      type: CirclePostType.plan,
      title: '五月槟城 + 兰卡威 6 天，慢一点走',
      content: '第一次把海岛和老城放在一起：前两天在乔治市吃壁画街的小吃，后四天飞兰卡威住海边，每天只排一个主景点。预算按两人算大概 9000 元，机票占了一半。',
      destination_code: 'malaysia',
      plan_snapshot: {
        title: '槟城 · 兰卡威 6 日慢游',
        destinationCode: 'malaysia',
        days: 6,
        startDate: '2026-05-16',
        totalCny: 9000,
      },
      images: ['/static/nocturne/cenang.jpg'],
      tags: ['海岛', '慢游'],
      status: CirclePostStatus.active,
    },
    {
      user_id: author.id,
      type: CirclePostType.photo,
      title: '珍南海滩的黄昏',
      content: '本来只打算坐一会儿，结果从日落一直待到天黑。海风很轻，岸边一排小摊刚好开张。',
      destination_code: 'malaysia',
      images: ['/static/nocturne/beach.jpg', '/static/nocturne/alor.jpg'],
      tags: ['落日', '兰卡威'],
      status: CirclePostStatus.active,
    },
    {
      user_id: author.id,
      type: CirclePostType.plan,
      title: '吉隆坡转机 3 天，别只逛商场',
      content: '把黑风洞放清晨、双子塔放夜里，中间留半天给马六甲一日游。转机党也能把经典地标收齐，而且不用天天换酒店。',
      destination_code: 'malaysia',
      plan_snapshot: {
        title: '吉隆坡 3 日中转线',
        destinationCode: 'malaysia',
        days: 3,
        startDate: '2026-06-06',
        totalCny: 4200,
      },
      images: [],
      tags: ['吉隆坡', '中转'],
      status: CirclePostStatus.active,
    },
  ];
  let seeded = 0;
  for (const seed of seeds) {
    if (await posts.existsBy({ user_id: author.id, title: seed.title })) continue;
    await posts.save(posts.create(seed));
    seeded += 1;
  }
  console.log(`circle demo posts seeded: ${seeded}`);
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
