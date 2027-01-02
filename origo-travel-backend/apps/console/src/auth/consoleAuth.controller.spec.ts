import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import { EmailVerificationType, TokenAudience } from '@travel/middleground';
import { ConsoleAuthController } from './consoleAuth.controller';

process.env.CONSOLE_JWT_SECRET = process.env.CONSOLE_JWT_SECRET || 'test-console-secret-key-at-least-32-chars-long';

function makeAdmin(overrides: Record<string, unknown> = {}) {
  return {
    id: 'admin-1',
    username: 'admin',
    email: 'admin@example.com',
    role: 'admin',
    status: AccountStatus.active,
    token_version: 3,
    password_hash: 'hash',
    email_verified_at: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function setup() {
  const admins = {
    findOneBy: jest.fn(),
    existsBy: jest.fn(),
    update: jest.fn(),
    findOneByOrFail: jest.fn(),
    manager: {
      transaction: jest.fn(async (fn: (m: unknown) => Promise<void>) =>
        fn({ update: jest.fn(), increment: jest.fn() }),
      ),
    },
  };
  const passwords = {
    verify: jest.fn(),
    hash: jest.fn(async () => 'new-hash'),
  };
  const cookies = { set: jest.fn(), clear: jest.fn() };
  const limiter = { hit: jest.fn(async () => undefined), reset: jest.fn(async () => undefined) };
  const email = {
    isVerificationEnabled: jest.fn(async () => true),
    verifyCode: jest.fn(async () => undefined),
  };
  const controller = new ConsoleAuthController(
    admins as never,
    passwords as never,
    cookies as never,
    limiter as never,
    email as never,
  );
  const reply = {} as never;
  return { controller, admins, passwords, cookies, limiter, email, reply };
}

describe('ConsoleAuthController emailLogin', () => {
  it('rejects when email login scene is disabled', async () => {
    const { controller, email, reply } = setup();
    email.isVerificationEnabled.mockResolvedValue(false);
    await expect(
      controller.emailLogin({ email: 'admin@example.com', code: '123456' }, '1.1.1.1', reply),
    ).rejects.toMatchObject({ code: ErrorCode.EMAIL_VERIFICATION_DISABLED });
    expect(email.verifyCode).not.toHaveBeenCalled();
  });

  it('verifies login code, signs console cookie and returns profile', async () => {
    const { controller, admins, cookies, limiter, email, reply } = setup();
    admins.findOneBy.mockResolvedValue(makeAdmin());
    const result = await controller.emailLogin(
      { email: 'Admin@Example.com', code: '123456' },
      '1.1.1.1',
      reply,
    );
    expect(email.isVerificationEnabled).toHaveBeenCalledWith({
      type: EmailVerificationType.login,
    });
    expect(email.verifyCode).toHaveBeenCalledWith({
      email: 'admin@example.com',
      code: '123456',
      type: EmailVerificationType.login,
    });
    expect(cookies.set).toHaveBeenCalledWith(
      expect.objectContaining({ audience: TokenAudience.console, reply }),
    );
    expect(limiter.reset).toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'admin-1', username: 'admin' });
  });

  it('rejects disabled admin and unknown email after code verification', async () => {
    const { controller, admins, cookies, email, reply } = setup();
    admins.findOneBy.mockResolvedValueOnce(makeAdmin({ status: AccountStatus.disabled }));
    await expect(
      controller.emailLogin({ email: 'admin@example.com', code: '123456' }, '1.1.1.1', reply),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_USER_DISABLED });

    email.verifyCode.mockClear();
    admins.findOneBy.mockResolvedValueOnce(null);
    await expect(
      controller.emailLogin({ email: 'nobody@example.com', code: '123456' }, '1.1.1.1', reply),
    ).rejects.toBeInstanceOf(CodedError);
    expect(cookies.set).not.toHaveBeenCalled();
  });
});

describe('ConsoleAuthController token_version bump on password change', () => {
  it('forgotPassword increments token_version column', async () => {
    const { controller, admins, passwords, email } = setup();
    admins.findOneBy.mockResolvedValue(makeAdmin());
    passwords.hash.mockResolvedValue('hashed-new');
    const increment = jest.fn();
    admins.manager.transaction.mockImplementationOnce(async (fn: (m: unknown) => Promise<void>) =>
      fn({ update: jest.fn(), increment }),
    );
    const res = await controller.forgotPassword({
      email: 'admin@example.com',
      code: '123456',
      new_password: 'new-password-123',
    });
    expect(email.verifyCode).toHaveBeenCalled();
    expect(increment).toHaveBeenCalledWith(
      expect.anything(),
      { id: 'admin-1' },
      'token_version',
      1,
    );
    expect(res).toEqual({ changed: true });
  });
});
