import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AI_CONFIG_KEY,
  DEFAULT_KB_AUTO_AUDIT_CONFIG,
  DestinationKbAudit,
  KbAuditStatus,
  KB_AUTO_AUDIT_CONFIG_KEY,
  KbAutoAuditConfig,
  KbAutoAuditMode,
  KbAutoAuditReport,
  SystemConfigService,
  SystemConfigStatus,
  SystemConfigType,
  buildKbAiAuditPrompt,
  buildKbAutoAuditReport,
  evaluateKbRules,
  mergeKbAiResult,
  normalizeAiConfig,
  normalizeKbAutoAuditConfig,
} from '@travel/middleground';
import type { KbAutoAuditConfigDto } from './kbAudits.dto';

@Injectable()
export class KbAutoAuditService {
  private readonly logger = new Logger(KbAutoAuditService.name);

  constructor(
    @InjectRepository(DestinationKbAudit) private readonly audits: Repository<DestinationKbAudit>,
    private readonly systemConfig: SystemConfigService,
  ) {}

  async getConfig(): Promise<KbAutoAuditConfig> {
    const raw = await this.systemConfig.getConfig<Partial<KbAutoAuditConfig>>({
      key: KB_AUTO_AUDIT_CONFIG_KEY,
      defaultValue: DEFAULT_KB_AUTO_AUDIT_CONFIG,
    });
    return normalizeKbAutoAuditConfig(raw);
  }

  private async loadAiConfig() {
    const raw = await this.systemConfig.getConfig({ key: AI_CONFIG_KEY });
    return normalizeAiConfig(raw);
  }

  async getConfigView() {
    const cfg = await this.getConfig();
    const ai = await this.loadAiConfig();
    return {
      mode: cfg.mode,
      auto_after_collect: cfg.autoAfterCollect,
      auto_approve_existing: cfg.autoApproveExisting,
      auto_approve_new_destination: cfg.autoApproveNewDestination,
      auto_approve_threshold: cfg.autoApproveThreshold,
      ai_configured: Boolean(ai && ai.provider === 'openai' && ai.apiKey),
    };
  }

  async updateConfig(dto: KbAutoAuditConfigDto) {
    const current = await this.getConfig();
    const next = normalizeKbAutoAuditConfig({
      mode: dto.mode ?? current.mode,
      autoAfterCollect: dto.auto_after_collect ?? current.autoAfterCollect,
      autoApproveExisting: dto.auto_approve_existing ?? current.autoApproveExisting,
      autoApproveNewDestination: dto.auto_approve_new_destination ?? current.autoApproveNewDestination,
      autoApproveThreshold: dto.auto_approve_threshold ?? current.autoApproveThreshold,
    });
    await this.systemConfig.save({
      dto: {
        key: KB_AUTO_AUDIT_CONFIG_KEY,
        name: '知识库自动审核配置',
        description: '知识库审核单自动审核策略（mode=off 关闭；rule_only 纯规则默认；rule_ai 规则+AI；热生效）',
        type: SystemConfigType.json,
        value: JSON.stringify(next),
        status: SystemConfigStatus.enabled,
      },
    });
    await this.systemConfig.refreshCache({ key: KB_AUTO_AUDIT_CONFIG_KEY });
    return this.getConfigView();
  }

  /**
   * 对一条待审单执行预审（规则 + 可选 AI）：
   * - 原子条件 UPDATE（仅当仍为 pending_review）写入 auto_audit 报告与 review_selections 预勾选；
   * - 返回报告供调用方决定是否走 review() 自动通过（review() 内还有悲观锁二次校验）。
   */
  async analyzeOne({
    id,
    modeOverride,
    allowAutoApply = true,
  }: {
    id: string;
    modeOverride?: KbAutoAuditMode;
    allowAutoApply?: boolean;
  }): Promise<KbAutoAuditReport> {
    const started = Date.now();
    const audit = await this.audits.findOneBy({ id });
    if (!audit) throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_FOUND });
    if (audit.audit_status !== KbAuditStatus.pendingReview) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_PENDING });
    }

    const cfg = await this.getConfig();
    const requestedMode: KbAutoAuditMode = modeOverride || cfg.mode;
    // off 模式下手动点“预审”仍产规则建议，但不自动通过
    const runMode: 'rule_only' | 'rule_ai' = requestedMode === 'rule_ai' ? 'rule_ai' : 'rule_only';
    const effectiveAllowAuto = allowAutoApply && cfg.mode !== 'off' && requestedMode !== 'off';

    const input = {
      targetType: audit.target_type,
      destinationCode: audit.destination_code,
      destinationName: audit.destination_name,
      payload: audit.payload || {},
    };
    const rule = evaluateKbRules(input);

    let report: KbAutoAuditReport;
    if (runMode === 'rule_only') {
      report = buildKbAutoAuditReport({
        mode: 'rule_only',
        cfg,
        targetType: audit.target_type,
        ...rule,
        elapsedMs: Date.now() - started,
        allowAutoApply: effectiveAllowAuto,
      });
    } else {
      const ai = await this.loadAiConfig();
      const ref = (audit.payload?.reference || {}) as Record<string, unknown>;
      const { prompt, indexedPois } = buildKbAiAuditPrompt({
        input,
        rule,
        extraRef: {
          wikivoyageSections: (ref.wikivoyageSections as Record<string, string>) || {},
          wikipediaExtract: (ref.wikipediaExtract as string) || '',
        },
      });
      const orderedRulePoiKeys = indexedPois.map((x) => x.key);

      let rawText: string | null = null;
      let aiError: string | null = null;
      const model = ai?.model || 'gpt-4o-mini';
      if (!ai || ai.provider !== 'openai' || !ai.apiKey) {
        aiError = `未启用 OpenAI 兼容模型（当前 provider=${ai?.provider || 'none'}，可在「系统配置 → AI 模型」切换 openai 并保存密钥）`; 
      } else {
        try {
          const timeoutMs = Math.min(Math.max(ai.timeout || 45, 5), 120) * 1000;
          const resp = await fetch(`${ai.apiBase}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${ai.apiKey}`,
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: 'system', content: '你是严谨的旅游知识库审核助手，只输出合法 JSON。' },
                { role: 'user', content: prompt },
              ],
              temperature: 0.1,
              max_tokens: 2500,
            }),
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (!resp.ok) {
            aiError = `LLM HTTP ${resp.status}`;
          } else {
            const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
            rawText = data.choices?.[0]?.message?.content || '';
            if (!rawText.trim()) aiError = 'LLM 返回内容为空';
          }
        } catch (err) {
          aiError = err instanceof Error ? err.message : String(err);
        }
      }

      const merged = mergeKbAiResult({ rawText, rule, orderedRulePoiKeys, model, aiError });
      report = buildKbAutoAuditReport({
        mode: 'rule_ai',
        cfg,
        targetType: audit.target_type,
        fieldDecisions: merged.fieldDecisions,
        poiDecisions: merged.poiDecisions,
        recommendedFields: merged.recommendedFields,
        recommendedPoiKeys: merged.recommendedPoiKeys,
        confidence: merged.confidence,
        risks: merged.risks,
        aiSummary: merged.summary,
        model: merged.model,
        aiError: merged.aiError,
        elapsedMs: Date.now() - started,
        allowAutoApply: effectiveAllowAuto,
      });
      if (aiError) {
        this.logger.warn(`kb auto-audit AI degraded for audit=${id}: ${aiError.slice(0, 120)}`);
      }
    }

    // 原子条件写入，绝不覆盖已被人工审核的单据
    const upd = await this.audits.update(
      { id, audit_status: KbAuditStatus.pendingReview },
      {
        auto_audit: report,
        review_selections: { fields: report.recommendedFields, poi_keys: report.recommendedPoiKeys },
      },
    );
    if (!upd.affected) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_PENDING });
    }
    return report;
  }
}
