import { SystemConfig, SystemConfigType } from '../entities/systemConfig.entity';
import { SystemConfigService } from './systemConfig.service';

describe('SystemConfigService.update masked secret merge', () => {
  function buildService(initial: Record<string, unknown>, key = 'ai_config') {
    const row = new SystemConfig();
    row.id = 'cfg-1';
    row.key = key;
    row.name = key;
    row.description = null;
    row.type = SystemConfigType.json;
    row.status = 1;
    row.extra = null;
    row.value = JSON.stringify(initial);
    row.created_at = new Date('2026-01-01T00:00:00.000Z');
    row.updated_at = new Date('2026-01-01T00:00:00.000Z');

    const configs = {
      findOneBy: jest.fn().mockResolvedValue(row),
      save: jest.fn(async (entity: SystemConfig) => entity),
    };
    const service = new SystemConfigService(configs as never);
    return { service, configs };
  }

  it('keeps stored api_key when update sends back the ****** mask', async () => {
    const { service, configs } = buildService({
      provider: 'openai',
      api_key: 'sk-real-secret-123',
      api_base: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });

    await service.update({
      id: 'cfg-1',
      dto: {
        value: JSON.stringify({
          provider: 'openai',
          api_key: '******',
          api_base: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
        }),
      },
    });

    const savedValue = JSON.parse((configs.save.mock.calls[0][0] as SystemConfig).value);
    expect(savedValue.api_key).toBe('sk-real-secret-123');
    expect(savedValue.api_base).toBe('https://api.deepseek.com/v1');
    expect(savedValue.model).toBe('deepseek-chat');
  });

  it('overwrites api_key with a new plaintext value and allows explicit clearing', async () => {
    const { service, configs } = buildService({ provider: 'openai', api_key: 'sk-old' });

    await service.update({ id: 'cfg-1', dto: { value: JSON.stringify({ provider: 'openai', api_key: 'sk-new' }) } });
    expect(JSON.parse((configs.save.mock.calls[0][0] as SystemConfig).value).api_key).toBe('sk-new');

    rowReset(configs.save.mock.calls[0][0] as SystemConfig, { provider: 'openai', api_key: 'sk-new' });
    await service.update({ id: 'cfg-1', dto: { value: JSON.stringify({ provider: 'openai', api_key: '' }) } });
    expect(JSON.parse((configs.save.mock.calls[1][0] as SystemConfig).value).api_key).toBe('');
  });

  it('merges nested sensitive fields and leaves non-sensitive values untouched', async () => {
    const { service, configs } = buildService(
      { smtp_pass: 'mail-secret', smtp_host: 'old.host', nested: { token: 'tok-1', retries: 3 } },
      'email_config',
    );

    await service.update({
      id: 'cfg-1',
      dto: {
        value: JSON.stringify({
          smtp_pass: '******',
          smtp_host: 'smtp.example.com',
          nested: { token: '******', retries: 5 },
        }),
      },
    });

    const saved = JSON.parse((configs.save.mock.calls[0][0] as SystemConfig).value);
    expect(saved).toEqual({
      smtp_pass: 'mail-secret',
      smtp_host: 'smtp.example.com',
      nested: { token: 'tok-1', retries: 5 },
    });
  });
});

function rowReset(row: SystemConfig, value: Record<string, unknown>) {
  row.value = JSON.stringify(value);
}

describe('SystemConfigService view masking & revealSecret policy', () => {
  function makeRow(key: string, type: SystemConfigType, raw: string) {
    const row = new SystemConfig();
    row.id = 'cfg-x';
    row.key = key;
    row.type = type;
    row.status = 1;
    row.value = raw;
    row.created_at = new Date('2026-01-01T00:00:00.000Z');
    row.updated_at = new Date('2026-01-01T00:00:00.000Z');
    return row;
  }

  it('shows plaintext for non-sensitive non-JSON rows and masks sensitive standalone rows', () => {
    let currentRow = makeRow('plain_flag', SystemConfigType.boolean, 'true');
    const configs = {
      findOneBy: jest.fn(() => Promise.resolve(currentRow)),
      save: jest.fn(async (r: SystemConfig) => r),
    };
    const service = new SystemConfigService(configs as never);
    return service.update({ id: 'cfg-x', dto: { value: 'true' } }).then(async (view) => {
      expect(view.value).toBe('true');
      currentRow = makeRow('api_token', SystemConfigType.string, 'tok-abc');
      const secretView = await service.update({ id: 'cfg-x', dto: { value: 'tok-abc' } });
      expect(secretView.value).toBe('******');
    });
  });

  it('rejects revealing non-sensitive fields and allows sensitive paths', async () => {
    const configs = {
      findOneBy: jest.fn().mockResolvedValue(
        makeRow('email_config', SystemConfigType.json, JSON.stringify({ smtp_host: 'smtp.163.com', smtp_pass: 'secret-pass' })),
      ),
    };
    const service = new SystemConfigService(configs as never);
    await expect(service.revealSecret({ id: 'cfg-x', path: 'smtp_host' })).rejects.toMatchObject({
      code: 'COMMON_VALIDATION_FAILED',
    });
    await expect(service.revealSecret({ id: 'cfg-x', path: 'smtp_pass' })).resolves.toEqual({
      path: 'smtp_pass',
      value: 'secret-pass',
    });
  });
});

describe('SystemConfigService.testAiConnection', () => {
  function buildAiService(stored: Record<string, unknown> | undefined) {
    const service = new SystemConfigService({ findOneBy: jest.fn() } as never);
    jest.spyOn(service, 'getConfig').mockResolvedValue(stored);
    return service;
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('passes mock provider without calling upstream and rejects missing api_key', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    const service = buildAiService(undefined);
    const mockRes = await service.testAiConnection({ draft: { provider: 'mock' } });
    expect(mockRes.ok).toBe(true);
    expect(mockRes.mock).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    const noKey = await service.testAiConnection({ draft: { provider: 'openai', api_key: '' } });
    expect(noKey.ok).toBe(false);
    expect(noKey.message).toContain('API Key');
  });

  it('falls back to stored api_key on masked draft and returns upstream reply + latency', async () => {
    const service = buildAiService({ provider: 'openai', api_key: 'sk-saved-secret', api_base: 'https://api.example.com/v1' });
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ model: 'deepseek-chat', choices: [{ message: { content: '连接正常' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }) as never,
    );
    const res = await service.testAiConnection({
      draft: { provider: 'openai', api_key: '******', api_base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    });
    expect(res.ok).toBe(true);
    expect(res.reply).toBe('连接正常');
    expect(res.model).toBe('deepseek-chat');
    const callArgs = fetchSpy.mock.calls[0];
    expect(String(callArgs[0])).toBe('https://api.deepseek.com/v1/chat/completions');
    expect((callArgs[1]?.headers as Record<string, string>).Authorization).toBe('Bearer sk-saved-secret');
  });

  it('redacts api_key from upstream error messages', async () => {
    const service = buildAiService({ provider: 'openai', api_key: 'sk-leak-check' });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('bad key sk-leak-check rejected', { status: 401 }) as never,
    );
    const res = await service.testAiConnection({ draft: { provider: 'openai', api_base: 'https://api.example.com/v1' } });
    expect(res.ok).toBe(false);
    expect(res.message).toContain('401');
    expect(res.message).not.toContain('sk-leak-check');
  });
});
