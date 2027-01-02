import { CodedError, ErrorCode } from '@travel/core';
import { AgentClient } from '../agent/agentClient';
import { AI_CONFIG_DEFAULTS, AI_CONFIG_KEY, normalizeAiConfig } from './aiConfig';
import { AiConfigService } from './aiConfig.service';
import type { SystemConfigService } from '../systemConfig';

describe('normalizeAiConfig', () => {
  it('defaults to mock and drops apiKey', () => {
    expect(normalizeAiConfig({ api_key: 'sk-secret' })).toEqual({
      provider: 'mock',
      apiBase: AI_CONFIG_DEFAULTS.apiBase,
      model: AI_CONFIG_DEFAULTS.model,
      timeout: AI_CONFIG_DEFAULTS.timeout,
      temperature: AI_CONFIG_DEFAULTS.temperature,
    });
  });

  it('normalizes openai fields and strips trailing slash', () => {
    expect(
      normalizeAiConfig({
        provider: 'openai',
        api_key: '  sk-req  ',
        api_base: 'https://llm.example.com/v1///',
        model: ' gpt-test ',
        timeout: 20,
        temperature: 0.1,
        extra_evil: 'ignored',
      }),
    ).toEqual({
      provider: 'openai',
      apiKey: 'sk-req',
      apiBase: 'https://llm.example.com/v1',
      model: 'gpt-test',
      timeout: 20,
      temperature: 0.1,
    });
  });

  it('clamps timeout and temperature', () => {
    const low = normalizeAiConfig({ provider: 'openai', api_key: 'k', timeout: 1, temperature: -1 });
    expect(low?.timeout).toBe(5);
    expect(low?.temperature).toBe(0);
    const high = normalizeAiConfig({ provider: 'openai', api_key: 'k', timeout: 9999, temperature: 9 });
    expect(high?.timeout).toBe(600);
    expect(high?.temperature).toBe(2);
  });

  it('falls back per-field on wrong types and rejects unknown provider', () => {
    const cfg = normalizeAiConfig({ provider: 'openai', api_key: 'k', model: 42, timeout: 'abc', api_base: 'ftp://x' });
    expect(cfg?.model).toBe(AI_CONFIG_DEFAULTS.model);
    expect(cfg?.timeout).toBe(AI_CONFIG_DEFAULTS.timeout);
    expect(cfg?.apiBase).toBe(AI_CONFIG_DEFAULTS.apiBase);
    expect(normalizeAiConfig({ provider: 'anthropic' })).toBeNull();
    expect(normalizeAiConfig(null)).toBeNull();
    expect(normalizeAiConfig('str')).toBeNull();
  });
});

describe('AiConfigService', () => {
  const serviceWith = (value: unknown): AiConfigService =>
    new AiConfigService({ getConfig: async () => value } as unknown as SystemConfigService);

  it('returns null when config is missing', async () => {
    await expect(serviceWith(undefined).resolveForRequest()).resolves.toBeNull();
  });

  it('returns null when provider is invalid', async () => {
    await expect(serviceWith({ provider: 'nope' }).resolveForRequest()).resolves.toBeNull();
  });

  it('reads the ai_config key', async () => {
    const getConfig = jest.fn(async () => ({ provider: 'mock' }));
    const service = new AiConfigService({ getConfig } as unknown as SystemConfigService);
    const result = await service.resolveForRequest();
    expect(getConfig).toHaveBeenCalledWith({ key: AI_CONFIG_KEY });
    expect(result?.provider).toBe('mock');
  });

  it('throws 503 TRIP_AI_NOT_CONFIGURED when openai has no api key', async () => {
    const service = serviceWith({ provider: 'openai', api_key: '  ' });
    await expect(service.resolveForRequest()).rejects.toMatchObject({
      code: ErrorCode.TRIP_AI_NOT_CONFIGURED,
      statusCode: 503,
    });
  });

  it('returns the openai config when complete', async () => {
    const service = serviceWith({ provider: 'openai', api_key: 'sk-req', model: 'req-model' });
    await expect(service.resolveForRequest()).resolves.toMatchObject({
      provider: 'openai',
      apiKey: 'sk-req',
      model: 'req-model',
    });
  });
});

describe('AgentClient aiConfig pass-through', () => {
  const baseRequest = {
    query: '3天马来西亚',
    startDate: '2027-02-01',
    prefs: {} as never,
    destination: {
      code: 'MY',
      name: '马来西亚',
      keywords: [],
      regionGroups: [] as never,
      geoRule: '',
      rainyMonths: [],
    },
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('puts aiConfig inside the signed JSON body', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false, code: 'X' }), { status: 500 }),
    );
    const client = new AgentClient();
    const aiConfig = { provider: 'openai' as const, apiKey: 'sk-req', apiBase: 'https://x/v1', model: 'req-model' };
    await expect(client.generate({ request: { ...baseRequest, aiConfig } })).rejects.toBeInstanceOf(CodedError);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/plan\/generate$/);
    const body = JSON.parse(String((init as RequestInit).body));
    expect(body.aiConfig).toEqual(aiConfig);
    expect((init as RequestInit).headers).toMatchObject({
      'X-Signature': expect.any(String),
      'X-Timestamp': expect.any(String),
      'X-Nonce': expect.any(String),
    });
  });

  it('omits aiConfig when not provided (legacy agent env path)', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false, code: 'X' }), { status: 500 }),
    );
    const client = new AgentClient();
    await expect(client.generate({ request: { ...baseRequest } })).rejects.toBeInstanceOf(CodedError);
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body).not.toHaveProperty('aiConfig');
  });

  it('maps PLAN_AI_CONFIG_INVALID to TRIP_AI_NOT_CONFIGURED', () => {
    const client = new AgentClient();
    let error: unknown;
    try {
      client.unwrap({ status: 400, payload: { success: false, code: 'PLAN_AI_CONFIG_INVALID' } });
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(CodedError);
    expect((error as CodedError).code).toBe(ErrorCode.TRIP_AI_NOT_CONFIGURED);
    expect((error as CodedError).statusCode).toBe(503);
  });
});
