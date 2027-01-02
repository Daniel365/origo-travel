import { CodedError, ErrorCode } from '@travel/core';
import { InstallService } from './install.service';

const TOKEN = 'env-install-token-0123456789abcdef-0123456789abcdef';

function buildHarness({
  adminCount = 0,
  tableReady = true,
  hasCoreTables = true,
  installToken = TOKEN,
}: {
  adminCount?: number;
  tableReady?: boolean;
  hasCoreTables?: boolean;
  installToken?: string;
} = {}) {
  const savedUsers: any[] = [];
  const adminRepo = {
    count: jest.fn().mockResolvedValue(adminCount),
    existsBy: jest.fn().mockResolvedValue(false),
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => ({ id: 'u1', ...v })),
  };
  const dataSource: any = {
    query: jest.fn(async (sql: string, params?: string[]) => {
      if (sql.includes('to_regclass')) {
        const exists = hasCoreTables && tableReady;
        return [{ reg: exists ? params?.[0] : null }];
      }
      return [];
    }),
    getMetadata: jest.fn(() => ({ tableName: 'console_user' })),
    getRepository: jest.fn(() => adminRepo),
    transaction: jest.fn(async (cb: (m: any) => any) =>
      cb({
        query: jest.fn().mockResolvedValue([]),
        getRepository: () => ({
          ...adminRepo,
          count: jest.fn().mockResolvedValue(adminCount),
        }),
      }),
    ),
  };
  const passwords = { hash: jest.fn(async ({ plain }) => `hashed:${plain}`) };
  const limiter = { hit: jest.fn().mockResolvedValue(undefined) };
  process.env.INSTALL_TOKEN = installToken;
  const service = new InstallService(dataSource, passwords as never, limiter as never);
  return { service, adminRepo, savedUsers, limiter };
}

describe('InstallService channel & token guard', () => {
  const dto = {
    install_token: TOKEN,
    username: 'rootadmin',
    password: 'secret12345',
    confirm_password: 'secret12345',
  };

  it('reports channel_open only when token configured and zero admins', async () => {
    const { service } = buildHarness({ adminCount: 0 });
    const status = await service.getStatus();
    expect(status.channel_open).toBe(true);
    expect(status.install_token_configured).toBe(true);

    const { service: busyService } = buildHarness({ adminCount: 2 });
    const closed = await busyService.getStatus();
    expect(closed.channel_open).toBe(false);
  });

  it('rejects createAdmin when server INSTALL_TOKEN is not configured', async () => {
    const { service } = buildHarness({ installToken: '' });
    await expect(service.createAdmin({ dto, ip: '127.0.0.1' })).rejects.toMatchObject({
      code: ErrorCode.INSTALL_TOKEN_NOT_CONFIGURED,
    });
  });

  it('rejects createAdmin with wrong INSTALL_TOKEN', async () => {
    const { service } = buildHarness();
    await expect(
      service.createAdmin({ dto: { ...dto, install_token: 'x'.repeat(40) }, ip: '127.0.0.1' }),
    ).rejects.toBeInstanceOf(CodedError);
  });

  it('rejects mismatched passwords with INSTALL_PASSWORD_MISMATCH', async () => {
    const { service } = buildHarness();
    await expect(
      service.createAdmin({ dto: { ...dto, confirm_password: 'different-pass-1' }, ip: '127.0.0.1' }),
    ).rejects.toMatchObject({
      code: ErrorCode.INSTALL_PASSWORD_MISMATCH,
    });
  });

  it('refuses to create a second admin once admin_count > 0 (channel auto-closed)', async () => {
    const { service } = buildHarness({ adminCount: 1 });
    await expect(service.createAdmin({ dto, ip: '127.0.0.1' })).rejects.toMatchObject({
      code: ErrorCode.INSTALL_CHANNEL_CLOSED,
    });
  });
});
