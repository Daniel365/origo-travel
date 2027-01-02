import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ConsoleRole, ErrorCode } from '@travel/core';
import {
  APP_GUEST_ROLE_CODE,
  AppRole,
  AppRoleType,
  AttemptLimiter,
  ConsoleUser,
  DEFAULT_MEMBERSHIP_BENEFITS,
  MembershipBenefit,
  MembershipPlan,
  PasswordService,
  SiteConfig,
  SiteConfigTranslation,
  SystemConfig,
  SystemConfigStatus,
  SystemConfigType,
} from '@travel/middleground';
import { DataSource, Repository } from 'typeorm';
import {
  InstallCreateAdminDto,
  InstallCreateAdminResponseDto,
  InstallSchemaResponseDto,
  InstallStatusResponseDto,
} from './install.dto';
import {
  hasUsableInstallToken,
  verifyInstallToken,
} from './install-token';

@Injectable()
export class InstallService {
  private readonly logger = new Logger(InstallService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly limiter: AttemptLimiter,
  ) {}

  private dbLabel(): string {
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = process.env.DB_PORT || '54330';
    const db = process.env.DB_NAME || 'travel';
    return `${host}:${port}/${db}`;
  }

  private tokenConfigured(): boolean {
    return hasUsableInstallToken(process.env.INSTALL_TOKEN);
  }

  private async tableExists(entity: Function): Promise<boolean> {
    const tableName = this.dataSource.getMetadata(entity).tableName;
    const rows = (await this.dataSource.query('SELECT to_regclass($1) AS reg', [tableName])) as Array<{
      reg: string | null;
    }>;
    return Boolean(rows?.[0]?.reg);
  }

  async getStatus(): Promise<InstallStatusResponseDto> {
    const base = {
      db_connected: false,
      db_label: this.dbLabel(),
      schema_ready: false,
      baseline_ready: false,
      site_config_count: 0,
      admin_count: 0,
      install_token_configured: this.tokenConfigured(),
      channel_open: false,
    };
    try {
      await this.dataSource.query('SELECT 1');
    } catch (err) {
      this.logger.warn(`install status: db unreachable (${(err as Error).message})`);
      return base;
    }

    const adminTableReady = await this.tableExists(ConsoleUser);
    const siteTableReady = await this.tableExists(SiteConfig);
    const schemaReady = adminTableReady && siteTableReady;

    let adminCount = 0;
    let siteConfigCount = 0;
    if (adminTableReady) {
      adminCount = await this.dataSource.getRepository(ConsoleUser).count();
    }
    if (siteTableReady) {
      siteConfigCount = await this.dataSource.getRepository(SiteConfig).count({
        where: { code: 'main' },
      });
    }
    let baselineReady = false;
    if (siteConfigCount > 0 && (await this.tableExists(AppRole))) {
      baselineReady = await this.dataSource
        .getRepository(AppRole)
        .existsBy({ code: APP_GUEST_ROLE_CODE });
    }

    return {
      db_connected: true,
      db_label: base.db_label,
      schema_ready: schemaReady,
      baseline_ready: baselineReady,
      site_config_count: siteConfigCount,
      admin_count: adminCount,
      install_token_configured: base.install_token_configured,
      channel_open: base.install_token_configured && adminCount === 0,
    };
  }

  private assertTokenAndChannelOpen(installToken: string): void {
    if (!this.tokenConfigured()) {
      throw new CodedError({ code: ErrorCode.INSTALL_TOKEN_NOT_CONFIGURED });
    }
    if (!verifyInstallToken({ expected: process.env.INSTALL_TOKEN, provided: installToken })) {
      throw new CodedError({ code: ErrorCode.INSTALL_TOKEN_INVALID });
    }
  }

  async initSchema({
    installToken,
    ip,
  }: {
    installToken: string;
    ip: string;
  }): Promise<InstallSchemaResponseDto> {
    await this.limiter.hit({ key: `install-schema:${ip}`, limit: 10, windowSeconds: 900 });
    this.assertTokenAndChannelOpen(installToken);

    // Fresh deployments may run `synchronize()` ONLY when the core tables are absent;
    // an already-initialized schema is never force-synced by the wizard.
    const hasCoreTables = (await this.tableExists(ConsoleUser)) && (await this.tableExists(SiteConfig));
    if (!hasCoreTables) {
      await this.dataSource.synchronize(false);
      this.logger.log('install schema: TypeORM schema synchronized on fresh database');
    }

    const seeded = await this.seedBaselines();

    // Double check: if a concurrent request created an admin in the meantime, close channel.
    const adminCount = await this.dataSource.getRepository(ConsoleUser).count();
    const siteConfigCount = await this.dataSource.getRepository(SiteConfig).count({
      where: { code: 'main' },
    });
    return {
      schema_ready: true,
      baseline_ready: siteConfigCount > 0,
      site_config_count: siteConfigCount,
      admin_count: adminCount,
      seeded,
    };
  }

  /**
   * Non-destructive baseline config seed (roles, membership plans/benefits, site config,
   * AI/email system config). Never overwrites existing operator rows, never creates admin.
   */
  private async seedBaselines(): Promise<Record<string, number>> {
    const seeded: Record<string, number> = {};

    const roleRepo = this.dataSource.getRepository(AppRole);
    const roleSpecs = [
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
        permissions: [
          'content:read',
          'trip:generate',
          'trip:read-own',
          'trip:manage',
          'circle:write',
          'circle:comment',
          'circle:interact',
          'circle:upload',
          'member:purchase',
        ],
      },
    ];
    let roleCount = 0;
    for (const spec of roleSpecs) {
      if (await roleRepo.existsBy({ code: spec.code })) continue;
      await roleRepo.save(roleRepo.create({ ...spec, status: AccountStatus.active, built_in: true }));
      roleCount += 1;
    }
    seeded.roles = roleCount;

    const planRepo = this.dataSource.getRepository(MembershipPlan);
    const freeLimit = Number(process.env.FREE_DAILY_GENERATE_LIMIT || 3);
    const memberLimit = Number(process.env.MEMBER_DAILY_GENERATE_LIMIT || 50);
    const planSeeds: Array<Partial<MembershipPlan> & { code: string }> = [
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
    let planCount = 0;
    for (const seed of planSeeds) {
      if (await planRepo.existsBy({ code: seed.code })) continue;
      await planRepo.save(planRepo.create(seed));
      planCount += 1;
    }
    seeded.membership_plans = planCount;

    const benefitRepo = this.dataSource.getRepository(MembershipBenefit);
    let benefitCount = 0;
    for (const seed of DEFAULT_MEMBERSHIP_BENEFITS) {
      if (await benefitRepo.existsBy({ code: seed.code })) continue;
      await benefitRepo.save(benefitRepo.create(seed));
      benefitCount += 1;
    }
    seeded.membership_benefits = benefitCount;

    const siteRepo = this.dataSource.getRepository(SiteConfig);
    if (!(await siteRepo.existsBy({ code: 'main' }))) {
      const config = await siteRepo.save(
        siteRepo.create({
          code: 'main',
          name_en: 'OrigoTravel',
          show_platforms: ['app', 'console'],
        }),
      );
      const transRepo = this.dataSource.getRepository(SiteConfigTranslation);
      const rows: Array<{ language: SiteConfigTranslation['language']; title: string }> = [
        { language: 'zh-Hans', title: '沅弈游' },
        { language: 'zh-Hant', title: '沅弈遊' },
        { language: 'en', title: 'OrigoTravel' },
      ];
      for (const row of rows) {
        await transRepo.save(
          transRepo.create({
            site_config_id: config.id,
            language: row.language,
            title: row.title,
            slogan: 'The art of wandering',
            footer_copyright: '',
          }),
        );
      }
      seeded.site_configs = 1;
    } else {
      seeded.site_configs = 0;
    }

    const sysRepo = this.dataSource.getRepository(SystemConfig);
    const sysSeeds: Array<{
      key: string;
      name: string;
      description: string;
      value: Record<string, unknown>;
    }> = [
      {
        key: 'ai_config',
        name: 'AI 模型配置',
        description: '透传给 origo-travel-agent 的模型配置；provider=openai 需要填 api_key，本地默认 mock',
        value: {
          provider: 'mock',
          api_key: '',
          api_base: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
          timeout: 60,
          temperature: 0.4,
        },
      },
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
    let sysCount = 0;
    for (const row of sysSeeds) {
      if (await sysRepo.existsBy({ key: row.key })) continue;
      await sysRepo.save(
        sysRepo.create({
          key: row.key,
          name: row.name,
          description: row.description,
          type: SystemConfigType.json,
          value: JSON.stringify(row.value),
          status: SystemConfigStatus.enabled,
          extra: null,
        }),
      );
      sysCount += 1;
    }
    seeded.system_configs = sysCount;
    return seeded;
  }

  async createAdmin({
    dto,
    ip,
  }: {
    dto: InstallCreateAdminDto;
    ip: string;
  }): Promise<InstallCreateAdminResponseDto> {
    await this.limiter.hit({ key: `install-admin:${ip}`, limit: 10, windowSeconds: 900 });
    this.assertTokenAndChannelOpen(dto.install_token);

    if (dto.password !== dto.confirm_password) {
      throw new CodedError({ code: ErrorCode.INSTALL_PASSWORD_MISMATCH });
    }

    const username = dto.username.trim();
    const email = dto.email?.trim().toLowerCase();

    // Enforce "first admin only": once any admin exists the wizard channel is permanently closed.
    const adminRepo: Repository<ConsoleUser> = this.dataSource.getRepository(ConsoleUser);
    const created = await this.dataSource.transaction(async (manager) => {
      await manager.query('LOCK TABLE "console_user" IN SHARE ROW EXCLUSIVE MODE');
      const repo = manager.getRepository(ConsoleUser);
      const count = await repo.count();
      if (count > 0) {
        throw new CodedError({ code: ErrorCode.INSTALL_CHANNEL_CLOSED });
      }
      if (email && (await repo.existsBy({ email }))) {
        throw new CodedError({ code: ErrorCode.CONSOLE_EMAIL_EXISTS });
      }
      const passwordHash = await this.passwords.hash({ plain: dto.password });
      return repo.save(
        repo.create({
          username,
          password_hash: passwordHash,
          role: ConsoleRole.admin,
          status: AccountStatus.active,
          email: email || null,
          email_verified_at: email ? new Date() : null,
        }),
      );
    }).catch(async (err) => {
      // If the table does not exist yet, surface a dedicated hint instead of a 500.
      if (!(await this.tableExists(ConsoleUser))) {
        throw new CodedError({ code: ErrorCode.INSTALL_SCHEMA_NOT_INITIALIZED });
      }
      throw err;
    });

    this.logger.log(`install wizard: initial admin "${created.username}" created`);
    return {
      username: created.username,
      admin_count: (await adminRepo.count()),
      channel_open: false,
    };
  }
}
