/**
 * 知识库审核单自动审核引擎（纯函数，不直接碰 DB）。
 * 三层漏斗：确定性规则守红线 → 可选 AI 语义筛选 → 高置信自动通过 / 低置信预勾选留人工。
 */

export type KbAutoAuditMode = 'off' | 'rule_only' | 'rule_ai';

export interface KbAutoAuditConfig {
  /** off = 关闭自动审核（抓取后只产待审单）；rule_only = 默认纯规则；rule_ai = 规则 + AI 语义筛选 */
  mode: KbAutoAuditMode;
  /** 抓取提交审核单后是否立即自动跑一次自动审核 */
  autoAfterCollect: boolean;
  /** 已有目的地是否允许自动通过（仅白名单字段与去重后的 POI） */
  autoApproveExisting: boolean;
  /** 新建国家是否允许自动通过建档（永远 enabled=false 且 visa=[]） */
  autoApproveNewDestination: boolean;
  /** 自动通过所需最低置信度（0.5~1） */
  autoApproveThreshold: number;
}

export const KB_AUTO_AUDIT_CONFIG_KEY = 'kb_auto_audit_config';

/** 用户拍板默认：默认纯规则（rule_only），新建国家允许自动通过但保持停用与空签证。 */
export const DEFAULT_KB_AUTO_AUDIT_CONFIG: KbAutoAuditConfig = {
  mode: 'rule_only',
  autoAfterCollect: true,
  autoApproveExisting: true,
  autoApproveNewDestination: true,
  autoApproveThreshold: 0.85,
};

export function normalizeKbAutoAuditConfig(raw?: Partial<KbAutoAuditConfig> | null): KbAutoAuditConfig {
  const r = raw || {};
  const mode: KbAutoAuditMode =
    r.mode === 'off' || r.mode === 'rule_only' || r.mode === 'rule_ai' ? r.mode : DEFAULT_KB_AUTO_AUDIT_CONFIG.mode;
  const t = typeof r.autoApproveThreshold === 'number' && Number.isFinite(r.autoApproveThreshold) ? r.autoApproveThreshold : DEFAULT_KB_AUTO_AUDIT_CONFIG.autoApproveThreshold;
  return {
    mode,
    autoAfterCollect: typeof r.autoAfterCollect === 'boolean' ? r.autoAfterCollect : DEFAULT_KB_AUTO_AUDIT_CONFIG.autoAfterCollect,
    autoApproveExisting: typeof r.autoApproveExisting === 'boolean' ? r.autoApproveExisting : DEFAULT_KB_AUTO_AUDIT_CONFIG.autoApproveExisting,
    autoApproveNewDestination: typeof r.autoApproveNewDestination === 'boolean' ? r.autoApproveNewDestination : DEFAULT_KB_AUTO_AUDIT_CONFIG.autoApproveNewDestination,
    autoApproveThreshold: Math.min(1, Math.max(0.5, Number(t.toFixed(2)))),
  };
}

export type KbAutoAuditDecision = 'auto_approved' | 'suggested' | 'skipped';

export interface KbAutoAuditFieldDecision {
  field: string;
  approve: boolean;
  reason: string;
}

export interface KbAutoAuditPoiDecision {
  key: string;
  name: string;
  keep: boolean;
  reason: string;
}

export interface KbAutoAuditReport {
  mode: 'rule_only' | 'rule_ai';
  decision: KbAutoAuditDecision;
  confidence: number;
  summary: string;
  risks: string[];
  recommendedFields: string[];
  recommendedPoiKeys: string[];
  fieldDecisions: KbAutoAuditFieldDecision[];
  poiDecisions: KbAutoAuditPoiDecision[];
  model?: string;
  aiError?: string | null;
  elapsedMs: number;
  checkedAt: string;
  autoApplied: boolean;
}

export interface RuleEvaluation {
  fieldDecisions: KbAutoAuditFieldDecision[];
  poiDecisions: KbAutoAuditPoiDecision[];
  recommendedFields: string[];
  recommendedPoiKeys: string[];
  confidence: number;
  risks: string[];
  /** 是否有无法自动放行的结构性问题 */
  hardManualRequired: boolean;
}

export interface KbAuditEvalInput {
  targetType: string;
  destinationCode: string;
  destinationName: string;
  payload: {
    fieldChanges?: Array<{ field: string; label: string; currentValue: unknown; proposedValue: unknown }>;
    applyWhitelist?: { rainyMonths?: number[]; fxTip?: { label: string; value: string } | null; keywordsToAppend?: string[] };
    poiCandidates?: Array<{
      key: string;
      code: string;
      name: string;
      category: string;
      summary: string;
      lat: number | null;
      lng: number | null;
      alreadyExists: boolean;
    }>;
    errors?: string[];
  };
}

function extractRateFromValue(v: unknown): number | null {
  if (!v) return null;
  const text = typeof v === 'string' ? v : typeof (v as { value?: unknown }).value === 'string' ? String((v as { value: unknown }).value) : '';
  const m = text.match(/≈\s*([0-9]+(?:\.[0-9]+)?)\s*CNY/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function evaluateKbRules(input: KbAuditEvalInput): RuleEvaluation {
  const payload = input.payload || {};
  const whitelist = payload.applyWhitelist || {};
  const changes = payload.fieldChanges || [];
  const errors = payload.errors || [];
  const risks: string[] = [];
  const fieldDecisions: KbAutoAuditFieldDecision[] = [];

  const changeFields = new Set(changes.map((c) => c.field));

  // 1) 雨季月份：必须是 1-12 非空整数
  if (changeFields.has('rainy_months') || (whitelist.rainyMonths && whitelist.rainyMonths.length > 0)) {
    const months = whitelist.rainyMonths || [];
    const valid = Array.isArray(months) && months.length > 0 && months.every((m) => Number.isInteger(m) && m >= 1 && m <= 12);
    fieldDecisions.push({
      field: 'rainy_months',
      approve: valid,
      reason: valid ? `Open-Meteo 历史降水计算雨季月份（${months.join('、')}月），范围校验合法` : '雨季月份为空或含非 1-12 的非法值，已默认不勾选',
    });
  }

  // 2) 汇率提示：正数 + 合理区间 + 较现值波动 <=30%
  if (changeFields.has('fx_tip') || whitelist.fxTip) {
    const rate = extractRateFromValue(whitelist.fxTip?.value);
    const curRate = extractRateFromValue(changes.find((c) => c.field === 'fx_tip')?.currentValue);
    let approve = rate !== null && rate > 0 && rate >= 0.000001 && rate <= 10000;
    let reason = approve
      ? `参考汇率数值合法（${rate} CNY），仅更新汇率提示文案`
      : '未获取到有效汇率或汇率超出 0.000001~10000 合理区间，已默认不勾选';
    if (approve && curRate && rate && Math.abs(rate - curRate) / curRate > 0.3) {
      approve = false;
      reason = `汇率较库内当前参考值（${curRate}）偏差超过 30%，防数据源异常，默认不勾选请人工确认`;
      risks.push(`汇率波动超 30%：${curRate} → ${rate}`);
    }
    fieldDecisions.push({ field: 'fx_tip', approve, reason });
  }

  // 3) 关键词别名：只追加并集，不覆盖
  if (changeFields.has('keywords') || (whitelist.keywordsToAppend && whitelist.keywordsToAppend.length > 0)) {
    const kw = whitelist.keywordsToAppend || [];
    fieldDecisions.push({
      field: 'keywords',
      approve: kw.length > 0,
      reason: kw.length > 0 ? `仅追加 Wikidata 官方别名 ${kw.length} 个到关键词并集，不删除原关键词` : '无可追加的新别名',
    });
  }

  // 4) POI 候选过滤（已存在、坐标缺失、长度异常、纯服务设施）
  const poiDecisions: KbAutoAuditPoiDecision[] = [];
  const seenNames = new Set<string>();
  for (const p of payload.poiCandidates || []) {
    let keep = true;
    let reason = `坐标齐全、未与库内景点重复，类别「${p.category || '景点'}」符合入库条件`;
    const cleanName = (p.name || '').trim();
    const lowerCat = (p.category || '').toLowerCase();
    const normName = cleanName.toLowerCase();

    if (p.alreadyExists) {
      keep = false;
      reason = '库内已存在同名或同编码景点，自动跳过防重复';
    } else if (cleanName.length < 2 || cleanName.length > 60) {
      keep = false;
      reason = `名称长度异常（${cleanName.length} 字符），不适合直接作为景点名`;
    } else if (/^(unknown|test|untitled|n\/a)\b/i.test(cleanName) || /\b(undefined|null)\b/i.test(cleanName)) {
      keep = false;
      reason = '名称含未知/占位字符，疑似脏数据';
    } else if (p.lat == null || p.lng == null || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) {
      keep = false;
      reason = '缺少有效经纬度坐标';
    } else if (lowerCat.includes('遊客中心') || lowerCat.includes('游客中心') || lowerCat.includes('visitor centre') || lowerCat.includes('visitor center')) {
      keep = false;
      reason = '属于游客中心/咨询服务设施而非核心景点，默认不勾选（需要可在人工模式手动勾回）';
    } else if (/^[\x20-\x7E]+$/.test(cleanName) && cleanName.split(/\s+/).length >= 8) {
      keep = false;
      reason = '纯英文超长描述性名称（≥8 个单词），可读性差，建议后续 AI 润色或人工处理';
    } else if (seenNames.has(normName)) {
      keep = false;
      reason = '与本批次其他候选重名，去重跳过';
    }

    if (keep) seenNames.add(normName);
    poiDecisions.push({ key: p.key, name: p.name, keep, reason });
  }

  if (errors.length > 0) {
    risks.push(`有 ${errors.length} 条数据源异常提示（异常源对应字段已自动跳过，不会伪造入库）`);
  }

  const recommendedFields = fieldDecisions.filter((d) => d.approve).map((d) => d.field);
  const recommendedPoiKeys = poiDecisions.filter((d) => d.keep).map((d) => d.key);

  let hardManualRequired = false;
  if (input.targetType === 'new_destination' && !whitelist && changes.length === 0 && poiDecisions.length === 0) {
    hardManualRequired = true;
    risks.push('新建目的地审核单没有任何可用字段或景点');
  }
  if (recommendedFields.length === 0 && recommendedPoiKeys.length === 0) {
    hardManualRequired = true;
    risks.push('本单没有可自动入库的字段或景点，留人工查看');
  }

  let confidence = 0.95;
  confidence -= Math.min(0.1, errors.length * 0.05);
  const rejectedFieldsCount = fieldDecisions.filter((d) => !d.approve).length;
  confidence -= rejectedFieldsCount * 0.25;
  const nonExistingPois = (payload.poiCandidates || []).filter((p) => !p.alreadyExists);
  if (nonExistingPois.length > 0 && recommendedPoiKeys.length === 0) confidence -= 0.2;
  if (hardManualRequired) confidence = Math.min(confidence, 0.3);
  confidence = Math.min(0.99, Math.max(0.05, Number(confidence.toFixed(2))));

  return {
    fieldDecisions,
    poiDecisions,
    recommendedFields,
    recommendedPoiKeys,
    confidence,
    risks,
    hardManualRequired,
  };
}

/** 构造给 LLM 的紧凑中文审校 Prompt（POI 用 0..N 序号避免回显长 key 出错）。 */
export function buildKbAiAuditPrompt({
  input,
  rule,
  extraRef,
}: {
  input: KbAuditEvalInput & { payload: KbAuditEvalInput['payload'] & { reference?: Record<string, unknown> } };
  rule: RuleEvaluation;
  extraRef?: { wikivoyageSections?: Record<string, string>; wikipediaExtract?: string };
}): { prompt: string; indexedPois: Array<{ index: number; key: string }> } {
  const nonExisting = (input.payload.poiCandidates || []).filter((p) => !p.alreadyExists);
  // 只把规则放行的 POI 交给 AI 精筛，AI 只能从中排除，不能复活规则已拒的项
  const ruleAllowedSet = new Set(rule.recommendedPoiKeys);
  const candidates = nonExisting.filter((p) => ruleAllowedSet.has(p.key)).slice(0, 120);
  const indexedPois = candidates.map((p, i) => ({ index: i, key: p.key }));

  const poisText = candidates
    .map((p, i) => `${i}. ${p.name}｜类别:${p.category || '景点'}｜简介:${(p.summary || '').slice(0, 90)}`)
    .join('\n');
  const fieldsText = rule.fieldDecisions.map((f) => `- ${f.field}: 规则建议${f.approve ? '通过' : '跳过'}（${f.reason}）`).join('\n');
  const wv = extraRef?.wikivoyageSections || {};
  const bg = [wv.climate ? `气候段摘:${wv.climate.slice(0, 300)}` : '', extraRef?.wikipediaExtract ? `百科摘要:${extraRef.wikipediaExtract.slice(0, 250)}` : '']
    .filter(Boolean)
    .join('\n');

  const prompt = [
    '你是资深出境游内容编辑，请审核一批自动抓取的目的地知识库变更与候选景点，输出严格 JSON（不要输出 markdown 代码块）。',
    `目的地：${input.destinationName}（${input.destinationCode}），类型：${input.targetType === 'new_destination' ? '新建国家建档（默认不上架）' : '已有目的地补全/校对'}`,
    '铁律：签证 visa 与安全提醒永不修改；只决定白名单字段（rainy_months 雨季、fx_tip 汇率提示、keywords 别名）与候选景点的取舍。',
    '背景参考：',
    bg || '（无额外背景）',
    '规则层对字段的初判：',
    fieldsText || '（无字段变更）',
    `候选景点列表（共 ${candidates.length} 个，格式「序号. 名称｜类别｜简介」）：`,
    poisText || '（无候选景点）',
    '筛选标准：景点要有旅游价值且名称适合展示给中国游客（排除行政区、过小的杂项、不知所云的纯标签、同义重复）；字段值明显可疑时才拒绝。',
    '严格按此 JSON 结构返回：',
    '{"risk_level":"low|medium|high","confidence":0.85,"summary":"一句话中文审核总结","reject_fields":[{"field":"fx_tip","reason":"原因"}],"poi_decisions":[{"index":0,"keep":true,"reason":"简短理由"}],"risks":["需要注意的风险点"]}',
  ].join('\n');

  return { prompt, indexedPois };
}

/** 把 LLM 文本解析并合并进规则结论（AI 只能做减法，不能突破规则红线；AI 失败保守降级留人工）。 */
export function mergeKbAiResult({
  rawText,
  rule,
  orderedRulePoiKeys,
  model,
  aiError,
}: {
  rawText?: string | null;
  rule: RuleEvaluation;
  orderedRulePoiKeys: string[];
  model?: string;
  aiError?: string | null;
}): Pick<KbAutoAuditReport, 'fieldDecisions' | 'poiDecisions' | 'recommendedFields' | 'recommendedPoiKeys' | 'confidence' | 'summary' | 'risks' | 'model' | 'aiError'> {
  const baseFail = (msg: string): ReturnType<typeof mergeKbAiResult> => ({
    fieldDecisions: rule.fieldDecisions,
    poiDecisions: rule.poiDecisions,
    recommendedFields: rule.recommendedFields,
    recommendedPoiKeys: rule.recommendedPoiKeys,
    confidence: Math.min(rule.confidence, 0.6),
    summary: `AI 审校未完成（${msg.slice(0, 120)}），已降级为规则预勾选结果，请人工确认后通过`,
    risks: [...rule.risks, 'AI 审校调用失败，本次未自动通过'],
    model: model || '',
    aiError: msg,
  });

  if (aiError) return baseFail(aiError);

  let parsed: {
    risk_level?: string;
    confidence?: number;
    summary?: string;
    reject_fields?: Array<{ field?: string; reason?: string }>;
    poi_decisions?: Array<{ index?: number; keep?: boolean; reason?: string }>;
    risks?: string[];
  } = {};
  try {
    const cleaned = String(rawText || '').replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('LLM 输出不含 JSON 对象');
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (err) {
    return baseFail(`AI JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
  }

  const risks = Array.from(new Set([...rule.risks, ...(Array.isArray(parsed.risks) ? parsed.risks.map((r) => String(r)).filter(Boolean) : [])]));

  const rejectedByAi = new Map<string, string>();
  for (const rf of Array.isArray(parsed.reject_fields) ? parsed.reject_fields : []) {
    if (rf && typeof rf.field === 'string' && rf.field) {
      rejectedByAi.set(rf.field, String(rf.reason || 'AI 判断该项不适合本次入库'));
    }
  }
  const fieldDecisions = rule.fieldDecisions.map((fd) => {
    const aiReject = rejectedByAi.get(fd.field);
    if (fd.approve && aiReject) {
      return { ...fd, approve: false, reason: `规则初判通过，AI 建议跳过：${aiReject}` };
    }
    return fd;
  });

  // AI POI 决策按 index → orderedRulePoiKeys 映射；AI 明确 keep:false 的排除，其余保留（避免漏输出把整单清空）
  const aiPoiByKey = new Map<string, { keep: boolean; reason: string }>();
  for (const pd of Array.isArray(parsed.poi_decisions) ? parsed.poi_decisions : []) {
    if (pd && typeof pd.index === 'number' && Number.isInteger(pd.index) && pd.index >= 0 && pd.index < orderedRulePoiKeys.length) {
      aiPoiByKey.set(orderedRulePoiKeys[pd.index], { keep: pd.keep !== false, reason: String(pd.reason || '') });
    }
  }

  const poiDecisions = rule.poiDecisions.map((pd) => {
    const ai = aiPoiByKey.get(pd.key);
    if (!pd.keep || !ai || ai.keep) {
      return pd;
    }
    return { ...pd, keep: false, reason: ai.reason ? `AI 建议跳过：${ai.reason}` : 'AI 判断旅游推荐价值较低，建议跳过' };
  });

  const aiConf = typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence) ? Math.min(1, Math.max(0, parsed.confidence)) : rule.confidence;
  let confidence = Math.min(rule.confidence, aiConf);
  const riskLevel = String(parsed.risk_level || 'low').toLowerCase();
  if (riskLevel === 'high') {
    confidence = Math.min(confidence, 0.5);
    if (!risks.includes('AI 判定本单风险等级高')) risks.push('AI 判定本单风险等级高');
  }

  const recommendedFields = fieldDecisions.filter((d) => d.approve).map((d) => d.field);
  const recommendedPoiKeys = poiDecisions.filter((d) => d.keep).map((d) => d.key);
  if (recommendedFields.length === 0 && recommendedPoiKeys.length === 0) {
    confidence = Math.min(confidence, 0.3);
  }

  const summary = String(parsed.summary || '').trim() ||
    `AI 审校完成：推荐字段 ${recommendedFields.length} 项、候选景点 ${recommendedPoiKeys.length} 个（置信度 ${(confidence * 100).toFixed(0)}%）`;

  return {
    fieldDecisions,
    poiDecisions,
    recommendedFields,
    recommendedPoiKeys,
    confidence: Number(confidence.toFixed(2)),
    summary,
    risks,
    model: model || '',
    aiError: null,
  };
}

/** 汇总规则结论为报告骨架，并按配置阈值计算自动放行 or 预勾选留人工。 */
export function buildKbAutoAuditReport({
  mode,
  cfg,
  targetType,
  fieldDecisions,
  poiDecisions,
  recommendedFields,
  recommendedPoiKeys,
  confidence,
  risks,
  aiSummary,
  model,
  aiError,
  elapsedMs,
  allowAutoApply,
}: {
  mode: 'rule_only' | 'rule_ai';
  cfg: KbAutoAuditConfig;
  targetType: string;
  fieldDecisions: KbAutoAuditFieldDecision[];
  poiDecisions: KbAutoAuditPoiDecision[];
  recommendedFields: string[];
  recommendedPoiKeys: string[];
  confidence: number;
  risks: string[];
  aiSummary?: string;
  model?: string;
  aiError?: string | null;
  elapsedMs: number;
  allowAutoApply: boolean;
}): KbAutoAuditReport {
  const targetAllowed = targetType === 'new_destination' ? cfg.autoApproveNewDestination : cfg.autoApproveExisting;
  const canAuto =
    allowAutoApply &&
    cfg.mode !== 'off' &&
    targetAllowed &&
    !aiError &&
    confidence >= cfg.autoApproveThreshold &&
    (recommendedFields.length > 0 || recommendedPoiKeys.length > 0);

  const decision: KbAutoAuditDecision = canAuto ? 'auto_approved' : 'suggested';
  const summary = canAuto
    ? `${mode === 'rule_ai' ? 'AI 辅助' : '纯规则'}自动审核通过（置信度 ${(confidence * 100).toFixed(0)}%）：自动入库字段 ${recommendedFields.length} 项、景点 ${recommendedPoiKeys.length} 个`
    : aiSummary && mode === 'rule_ai' && !aiError
      ? `AI 预审建议（置信度 ${(confidence * 100).toFixed(0)}%，未自动通过）：${aiSummary}。已按建议预勾选，人工确认后入库`
      : `规则预审完成（置信度 ${(confidence * 100).toFixed(0)}%，未自动通过）：推荐字段 ${recommendedFields.length} 项、景点 ${recommendedPoiKeys.length} 个已预勾选，请确认后通过`;

  return {
    mode,
    decision,
    confidence,
    summary,
    risks,
    recommendedFields,
    recommendedPoiKeys,
    fieldDecisions,
    poiDecisions,
    model,
    aiError: aiError || null,
    elapsedMs,
    checkedAt: new Date().toISOString(),
    autoApplied: false,
  };
}
