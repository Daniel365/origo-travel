import { Injectable, Logger } from '@nestjs/common';
import { CodedError, ErrorCode, Prefs, RegionGroup } from '@travel/core';
import { AgentPlan, AgentPlanValidator } from './agentPlanValidator';
import type { AgentAiConfig } from '../ai/aiConfig';
import { BackendSigner } from './backendSigner';

export const AGENT_API_PREFIX = '/api/v1';
export const AGENT_GENERATE_PATH = `${AGENT_API_PREFIX}/plan/generate`;
export const AGENT_AUDIT_PATH = `${AGENT_API_PREFIX}/audit/text`;

export type AgentAuditDecision = 'approve' | 'reject' | 'manual';
export type AgentAuditRiskLevel = 'none' | 'low' | 'medium' | 'high';

export interface AgentAuditHit {
  field: string;
  word: string;
  riskType: string;
  level: AgentAuditRiskLevel;
  rule: string | null;
}

export interface AgentAuditResult {
  decision: AgentAuditDecision;
  riskLevel: AgentAuditRiskLevel;
  riskType: string | null;
  hits: AgentAuditHit[];
  matchedWords: string[];
  matchedRules: string[];
  wordsVersion: string;
  latencyMs: number;
  mode: string;
}

export interface AgentAuditRequest {
  scene: 'circle_post' | 'circle_comment';
  fields: Record<string, string>;
  requestId: string;
}

export interface AgentGenerateRequest {
  query: string;
  startDate: string;
  prefs: Prefs;
  destination: {
    code: string;
    name: string;
    keywords: string[];
    regionGroups: RegionGroup[];
    geoRule: string;
    rainyMonths: number[];
  };
  /** 请求级模型配置（来自 backend system_config.ai_config），缺省时 agent 用自身环境变量 */
  aiConfig?: AgentAiConfig;
}

@Injectable()
export class AgentClient {
  private readonly logger = new Logger(AgentClient.name);
  private readonly validator = new AgentPlanValidator();

  baseUrl(): string {
    return (process.env.AGENT_BASE_URL || 'http://127.0.0.1:3100').replace(/\/+$/, '');
  }

  timeoutMs(): number {
    return Number(process.env.AGENT_TIMEOUT_MS || 60000);
  }

  signer(): BackendSigner {
    return new BackendSigner(process.env.AGENT_API_KEY || '');
  }

  /** 内容审核判定；任何网络 / 协议 / 结构异常返回 null，由编排层按 manual 兜底（绝不自动放行） */
  async auditContent({ request }: { request: AgentAuditRequest }): Promise<AgentAuditResult | null> {
    const text = JSON.stringify(request);
    const body = Buffer.from(text, 'utf8');
    const headers = this.signer().headers({ method: 'POST', path: AGENT_AUDIT_PATH, body });
    const timeoutMs = Number(process.env.AGENT_AUDIT_TIMEOUT_MS || 8000);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}${AGENT_AUDIT_PATH}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Timestamp': headers['X-Timestamp'],
          'X-Nonce': headers['X-Nonce'],
          'X-Signature': headers['X-Signature'],
        },
        body: text,
        signal: AbortSignal.timeout(Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 8000),
      });
    } catch (err) {
      this.logger.warn(`audit agent unreachable: ${String(err)}`);
      return null;
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (err) {
      this.logger.warn(`audit agent invalid json: ${String(err)}`);
      return null;
    }
    const result = this.parseAuditResult({ status: response.status, payload });
    if (!result) {
      this.logger.warn(`audit agent unusable response status=${response.status} requestId=${request.requestId}`);
    }
    return result;
  }

  private parseAuditResult({ status, payload }: { status: number; payload: unknown }): AgentAuditResult | null {
    if (status !== 200 || !this.isObject(payload) || payload.success !== true) {
      return null;
    }
    const data = payload.data;
    if (!this.isObject(data)) {
      return null;
    }
    const decision = data.decision;
    if (decision !== 'approve' && decision !== 'reject' && decision !== 'manual') {
      return null;
    }
    const riskLevel: AgentAuditRiskLevel = this.isRiskLevel(data.riskLevel) ? data.riskLevel : 'medium';
    const riskType = typeof data.riskType === 'string' && data.riskType.trim() ? data.riskType.trim() : null;
    const matchedWords = Array.isArray(data.matchedWords)
      ? data.matchedWords.filter((item): item is string => typeof item === 'string')
      : [];
    const matchedRules = Array.isArray(data.matchedRules)
      ? data.matchedRules.filter((item): item is string => typeof item === 'string')
      : [];
    const hits: AgentAuditHit[] = Array.isArray(data.hits)
      ? data.hits
          .filter((item): item is Record<string, unknown> => this.isObject(item))
          .map((item) => ({
            field: typeof item.field === 'string' ? item.field : '',
            word: typeof item.word === 'string' ? item.word : '',
            riskType: typeof item.riskType === 'string' ? item.riskType : 'other',
            level: this.isRiskLevel(item.level) ? item.level : 'medium',
            rule: typeof item.rule === 'string' ? item.rule : null,
          }))
      : [];
    return {
      decision,
      riskLevel,
      riskType,
      hits,
      matchedWords,
      matchedRules,
      wordsVersion: typeof data.wordsVersion === 'string' ? data.wordsVersion : '',
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
      mode: typeof data.mode === 'string' ? data.mode : 'rule',
    };
  }

  private isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private isRiskLevel(value: unknown): value is AgentAuditRiskLevel {
    return value === 'none' || value === 'low' || value === 'medium' || value === 'high';
  }

  async generate({ request }: { request: AgentGenerateRequest }): Promise<AgentPlan> {
    const text = JSON.stringify(request);
    const body = Buffer.from(text, 'utf8');
    const headers = this.signer().headers({ method: 'POST', path: AGENT_GENERATE_PATH, body });
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}${AGENT_GENERATE_PATH}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Timestamp': headers['X-Timestamp'],
          'X-Nonce': headers['X-Nonce'],
          'X-Signature': headers['X-Signature'],
        },
        body: text,
        signal: AbortSignal.timeout(this.timeoutMs()),
      });
    } catch (err) {
      this.logger.warn(`agent unreachable: ${String(err)}`);
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_UNAVAILABLE });
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (_err) {
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_INVALID_RESPONSE });
    }
    return this.unwrap({ status: response.status, payload });
  }

  unwrap({ status, payload }: { status: number; payload: unknown }): AgentPlan {
    if (!this.validator.isBag(payload)) {
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_INVALID_RESPONSE });
    }
    if (status === 422 && payload.code === 'PLAN_UNSUPPORTED_DESTINATION') {
      throw new CodedError({ code: ErrorCode.TRIP_DESTINATION_UNSUPPORTED });
    }
    if (status === 400 && payload.code === 'PLAN_AI_CONFIG_INVALID') {
      this.logger.warn('agent rejected aiConfig as invalid');
      throw new CodedError({ code: ErrorCode.TRIP_AI_NOT_CONFIGURED });
    }
    if (status >= 500 && payload.code !== 'PLAN_LLM_INVALID_OUTPUT') {
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_UNAVAILABLE });
    }
    if (status !== 200 || payload.success !== true) {
      this.logger.warn(`agent failure status=${status} code=${JSON.stringify(payload.code)}`);
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_INVALID_RESPONSE });
    }
    const plan = this.validator.validate({ data: payload.data });
    if (!plan) {
      throw new CodedError({ code: ErrorCode.TRIP_AGENT_INVALID_RESPONSE });
    }
    return plan;
  }
}
