/**
 * AI 配置：从 system_config（key=ai_config）归一化为下发给 origo-travel-agent 的线格式。
 * 字段以 snake_case 存库、以 camelCase 下发（与 agent 的 AiConfig 对齐）。
 */

export const AI_CONFIG_KEY = 'ai_config';

export type AgentAiProvider = 'mock' | 'openai';

/** 下发给 agent 的 `PlanRequest.aiConfig`，参与 HMAC 签名，禁止落日志。 */
export interface AgentAiConfig {
  provider: AgentAiProvider;
  apiKey?: string;
  apiBase?: string;
  model?: string;
  timeout?: number;
  temperature?: number;
}

export const AI_CONFIG_DEFAULTS = {
  provider: 'mock' as AgentAiProvider,
  apiBase: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  timeout: 60,
  temperature: 0.4,
} as const;

export const AI_CONFIG_TIMEOUT_MIN = 5;
export const AI_CONFIG_TIMEOUT_MAX = 600;
export const AI_CONFIG_TEMPERATURE_MIN = 0;
export const AI_CONFIG_TEMPERATURE_MAX = 2;

const PROVIDERS: AgentAiProvider[] = ['mock', 'openai'];

function trimmed(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function clampNumber(value: unknown, min: number, max: number): number | undefined {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(num)) return undefined;
  return Math.min(max, Math.max(min, num));
}

/**
 * 白名单归一化：
 * - 只取 provider / api_key / api_base / model / timeout / temperature
 * - 缺省或类型非法的单个字段回落默认值；provider 缺失按默认 mock；provider 不在白名单 → null（视为配置无效）
 * - provider=mock 时不向 agent 下发 apiKey（避免密钥无谓外传）
 */
export function normalizeAiConfig(raw: unknown): AgentAiConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const provider = source.provider ?? AI_CONFIG_DEFAULTS.provider;
  if (typeof provider !== 'string' || !PROVIDERS.includes(provider as AgentAiProvider)) {
    return null;
  }
  const apiBaseRaw = trimmed(source.api_base);
  const apiBase = apiBaseRaw && /^https?:\/\/[^\s]+$/i.test(apiBaseRaw) ? apiBaseRaw.replace(/\/+$/, '') : AI_CONFIG_DEFAULTS.apiBase;
  const model = trimmed(source.model) ?? AI_CONFIG_DEFAULTS.model;
  const timeout = clampNumber(source.timeout, AI_CONFIG_TIMEOUT_MIN, AI_CONFIG_TIMEOUT_MAX) ?? AI_CONFIG_DEFAULTS.timeout;
  const temperature =
    clampNumber(source.temperature, AI_CONFIG_TEMPERATURE_MIN, AI_CONFIG_TEMPERATURE_MAX) ??
    AI_CONFIG_DEFAULTS.temperature;
  if (provider === 'mock') {
    return { provider: 'mock', apiBase, model, timeout, temperature };
  }
  return {
    provider: 'openai',
    apiKey: typeof source.api_key === 'string' ? source.api_key.trim() : '',
    apiBase,
    model,
    timeout,
    temperature,
  };
}
