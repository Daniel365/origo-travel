import { ErrorCode } from '@travel/core';
import { EmailVerificationType } from '@travel/middleground';
import { ConsoleEmailController } from './email.controller';

function setup(enabled = true) {
  const email = {
    isVerificationEnabled: jest.fn(async (_opts: { type: EmailVerificationType }) => enabled),
    isLocalMode: jest.fn(async () => true),
    sendCode: jest.fn(async () => ({
      sent: true,
      expires_in: 300,
      local_mode: true,
      devCode: '654321',
    })),
    verifyCode: jest.fn(async () => undefined),
  };
  const admins = { existsBy: jest.fn(async () => true) };
  const controller = new ConsoleEmailController(email as never, admins as never);
  return { controller, email, admins };
}

describe('ConsoleEmailController status & login scene', () => {
  it('reports per-scene switches and local mode', async () => {
    const { controller, email } = setup();
    email.isVerificationEnabled.mockImplementation(async ({ type }) =>
      type === EmailVerificationType.login ? false : true,
    );
    const status = await controller.status();
    expect(status).toEqual({
      register: true,
      reset_password: true,
      bind_email: true,
      login: false,
      local_mode: true,
    });
  });

  it('sends login code for known admin when scene enabled', async () => {
    const { controller, email } = setup(true);
    const res = await controller.sendCode(
      { email: 'admin@example.com', type: EmailVerificationType.login },
      '1.2.3.4',
    );
    expect(email.sendCode).toHaveBeenCalledWith({
      email: 'admin@example.com',
      type: EmailVerificationType.login,
      ip: '1.2.3.4',
    });
    expect(res.sent).toBe(true);
  });

  it('returns anti-enumeration response for unknown email on login scene', async () => {
    const { controller, email, admins } = setup(true);
    admins.existsBy.mockResolvedValueOnce(false);
    const res = await controller.sendCode(
      { email: 'ghost@example.com', type: EmailVerificationType.login },
      '1.2.3.4',
    );
    expect(res.sent).toBe(true);
    expect(email.sendCode).not.toHaveBeenCalled();
  });

  it('returns sent:false when login scene disabled and forbids register type', async () => {
    const { controller, email } = setup(false);
    const res = await controller.sendCode(
      { email: 'admin@example.com', type: EmailVerificationType.login },
      '1.2.3.4',
    );
    expect(res).toEqual({ sent: false, expires_in: 0, local_mode: false });
    expect(email.sendCode).not.toHaveBeenCalled();

    await expect(
      controller.sendCode(
        { email: 'admin@example.com', type: EmailVerificationType.register },
        '1.2.3.4',
      ),
    ).rejects.toMatchObject({ code: ErrorCode.COMMON_FORBIDDEN });
  });
});
