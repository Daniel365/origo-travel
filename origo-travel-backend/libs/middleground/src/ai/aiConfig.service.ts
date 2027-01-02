import { Injectable, Logger } from '@nestjs/common';
import { CodedError, ErrorCode } from '@travel/core';
import { SystemConfigService } from '../systemConfig';
import { AI_CONFIG_KEY, AgentAiConfig, normalizeAiConfig } from './aiConfig';

/**
 * 请求级 AI 配置解析：
 * - 配置缺失 / 已停用 / provider 非法 → null（调用方走 agent 环境变量旧路径）
 * - provider=openai 但缺 api_key → 503 TRIP_AI_NOT_CONFIGURED（不静默降级 mock）
 * - 明文 key 只放进返回对象，任何日志都不打印
 */
@Injectable()
export class AiConfigService {
  private readonly logger = new Logger(AiConfigService.name);

  constructor(private readonly configs: SystemConfigService) {}

  async resolveForRequest(): Promise<AgentAiConfig | null> {
    let raw: unknown;
    try {
      raw = await this.configs.getConfig<unknown>({ key: AI_CONFIG_KEY });
    } catch (err) {
      this.logger.warn(`ai_config read failed, fallback to agent env: ${String(err)}`);
      return null;
    }
    if (raw === undefined || raw === null) {
      return null;
    }
    const config = normalizeAiConfig(raw);
    if (!config) {
      this.logger.warn('ai_config provider invalid, fallback to agent env');
      return null;
    }
    if (config.provider === 'openai' && !config.apiKey) {
      this.logger.warn('ai_config provider=openai but api_key is empty');
      throw new CodedError({ code: ErrorCode.TRIP_AI_NOT_CONFIGURED });
    }
    return config;
  }
}
