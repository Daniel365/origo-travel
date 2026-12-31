import { Injectable, Logger } from '@nestjs/common';
import { CodedError, ErrorCode, Prefs, RegionGroup } from '@travel/core';
import { AgentPlan, AgentPlanValidator } from './agentPlanValidator';
import { BackendSigner } from './backendSigner';

export const AGENT_API_PREFIX = '/api/v1';
export const AGENT_GENERATE_PATH = `${AGENT_API_PREFIX}/plan/generate`;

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
