import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  Attraction,
  collectKbDraft,
  discoverCountryCandidates,
  ConsoleUser,
  DEFAULT_KB_SOURCES,
  Destination,
  DestinationCacheService,
  DestinationKbAudit,
  KbAuditStatus,
  KbCollectDto,
  KB_SOURCE_OPTIONS,
  KbSourceKey,
  submitKbAuditDraft,
} from './kbAudits.deps';
import type { KbAuditListQueryDto, KbAutoAuditBatchDto, KbAutoAuditConfigDto, KbAutoAuditRunDto, KbReviewDto } from './kbAudits.dto';
import { KbAutoAuditService } from './kbAutoAudit.service';
import type { DestinationKbAudit as KbAuditEntity } from '@travel/middleground';
import { CodeDictionaryService } from '@travel/middleground';

export interface KbCollectJob {
  id: string;
  status: 'running' | 'completed' | 'failed';
  total: number;
  completed: number;
  current_target: string | null;
  logs: string[];
  audit_ids: string[];
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

@Injectable()
export class KbAuditsService {
  private readonly logger = new Logger(KbAuditsService.name);
  private readonly jobs = new Map<string, KbCollectJob>();
  private readonly autoJobs = new Map<string, { job_id: string; status: 'running' | 'completed' | 'failed'; total: number; completed: number; auto_approved: number; suggested: number; failed: number; logs: string[]; error: string | null; started_at: string; finished_at: string | null }>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(DestinationKbAudit) private readonly audits: Repository<DestinationKbAudit>,
    @InjectRepository(Destination) private readonly destinations: Repository<Destination>,
    @InjectRepository(ConsoleUser) private readonly consoleUsers: Repository<ConsoleUser>,
    private readonly destinationCache: DestinationCacheService,
    private readonly autoAudit: KbAutoAuditService,
    private readonly codeDict: CodeDictionaryService,
  ) {}

  async list({ query }: { query: KbAuditListQueryDto }) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.page_size || 20)));
    const qb = this.audits.createQueryBuilder('a');
    if (query.status) qb.andWhere('a.audit_status = :status', { status: query.status });
    if (query.destination_id) qb.andWhere('a.destination_id = :did', { did: query.destination_id });
    if (query.destination_code) qb.andWhere('a.destination_code = :dc', { dc: query.destination_code });
    if (query.target_type) qb.andWhere('a.target_type = :tt', { tt: query.target_type });
    if (query.keyword?.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      qb.andWhere('(a.destination_name ILIKE :kw OR a.destination_code ILIKE :kw)', { kw });
    }
    qb.orderBy('a.created_at', 'DESC').skip((page - 1) * pageSize).take(pageSize);
    const [list, total] = await qb.getManyAndCount();
    return { list, page_info: { total, page, page_size: pageSize } };
  }

  async details(id: string): Promise<DestinationKbAudit> {
    const row = await this.audits.findOneBy({ id });
    if (!row) throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_FOUND });
    return row;
  }

  async summary() {
    const rows = await this.audits
      .createQueryBuilder('a')
      .select('a.audit_status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('a.audit_status')
      .getRawMany<{ status: KbAuditStatus; count: string }>();
    const countMap: Record<string, number> = {};
    for (const r of rows) countMap[r.status] = Number(r.count) || 0;
    const pendingRows = await this.audits.find({
      where: { audit_status: KbAuditStatus.pendingReview },
      select: { destination_id: true },
    });
    return {
      pending_review: countMap[KbAuditStatus.pendingReview] || 0,
      approved: countMap[KbAuditStatus.approved] || 0,
      review_rejected: countMap[KbAuditStatus.reviewRejected] || 0,
      canceled: countMap[KbAuditStatus.canceled] || 0,
      total: rows.reduce((acc, r) => acc + (Number(r.count) || 0), 0),
      pending_destination_ids: Array.from(
        new Set(pendingRows.map((r) => r.destination_id).filter((x): x is string => Boolean(x))),
      ),
    };
  }

  sourceOptions() {
    return KB_SOURCE_OPTIONS;
  }

  async startCollect({ dto }: { dto: KbCollectDto }) {
    if (dto.mode === 'discover') {
      const keyword = (dto.keyword || '').trim();
      if (!keyword) throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      const limit = Math.min(8, Math.max(1, Number(dto.limit || 3)));
      const sources: KbSourceKey[] = dto.sources
        ? (KB_SOURCE_OPTIONS.map((o) => o.key).filter((k) => dto.sources!.includes(k)) as KbSourceKey[])
        : [...DEFAULT_KB_SOURCES];
      const job: KbCollectJob = {
        id: crypto.randomUUID(),
        status: 'running',
        total: limit,
        completed: 0,
        current_target: `搜索候选国家「${keyword}」中`,
        logs: [`开始知识库抓取（发现新目的地）：关键词「${keyword}」，最多 ${limit} 个，数据源 ${sources.join(', ') || '无'}`],
        audit_ids: [],
        error: null,
        started_at: new Date().toISOString(),
        finished_at: null,
      };
      this.jobs.set(job.id, job);
      void this.runDiscoverCollectJob({ job, keyword, limit, sources }).catch((err) => {
        job.status = 'failed';
        job.error = err instanceof Error ? err.message : String(err);
        job.finished_at = new Date().toISOString();
      });
      return { job_id: job.id };
    }

    const all = await this.destinations.find();
    let targets: Destination[];
    if (dto.destination_codes?.length) {
      const wanted = dto.destination_codes.map((s) => s.trim().toLowerCase()).filter(Boolean);
      targets = all.filter((d) => wanted.includes(d.code.toLowerCase()) || wanted.includes(d.name.toLowerCase()));
    } else {
      targets = all.filter((d) => d.enabled);
    }
    if (!targets.length) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_DESTINATION_MISSING });
    }

    let sources: KbSourceKey[] = dto.sources
      ? (KB_SOURCE_OPTIONS.map((o) => o.key).filter((k) => dto.sources!.includes(k)) as KbSourceKey[])
      : [...DEFAULT_KB_SOURCES];
    if (dto.include_pois === false) {
      sources = sources.filter((k) => k !== 'poi' && k !== 'osm');
    }

    // 淘汰旧任务，最多保留 50 个任务快照
    if (this.jobs.size > 50) {
      const keys = Array.from(this.jobs.keys()).slice(0, this.jobs.size - 50);
      for (const k of keys) this.jobs.delete(k);
    }

    const job: KbCollectJob = {
      id: crypto.randomUUID(),
      status: 'running',
      total: targets.length,
      completed: 0,
      current_target: null,
      logs: [`开始抓取：共 ${targets.length} 个目的地，数据源 ${sources.join(', ') || '无'}`],
      audit_ids: [],
      error: null,
      started_at: new Date().toISOString(),
      finished_at: null,
    };
    this.jobs.set(job.id, job);

    void this.runCollectJob({ job, targets, sources }).catch((err) => {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      job.finished_at = new Date().toISOString();
      this.logger.error(`KB collect job ${job.id} failed: ${job.error}`);
    });

    return { job_id: job.id };
  }

  private async runDiscoverCollectJob({
    job,
    keyword,
    limit,
    sources,
  }: {
    job: KbCollectJob;
    keyword: string;
    limit: number;
    sources: KbSourceKey[];
  }): Promise<void> {
    try {
      job.logs.push('正在从 Wikidata 检索候选国家（P31=Q6256）并排除库中已有目的地...');
      const existing = await this.destinations.find();
      const candidates = await discoverCountryCandidates({
        keyword,
        limit,
        existing: existing.map((d) => ({ code: d.code, name: d.name, keywords: d.keywords || [] })),
      });
      job.total = candidates.length;
      if (!candidates.length) {
        job.status = 'completed';
        job.current_target = null;
        job.finished_at = new Date().toISOString();
        job.logs.push('未发现新的未入库国家候选（该关键词匹配的国家可能均已入库或不存在）');
        return;
      }
      job.logs.push(`发现 ${candidates.length} 个未入库候选国家：${candidates.map((c) => `${c.name}(${c.code})`).join('、')}`);

      for (const c of candidates) {
        job.current_target = `${c.name}（新目的地候选）`;
        job.logs.push(`=== [新建候选 ${c.code}] ${c.name} 开始多源抓取 ===`);
        try {
          const pseudoDest = {
            code: c.code,
            name: c.name,
            keywords: [c.nameEn],
            rainy_months: [],
            tips: [],
          } as Destination;
          const draft = await collectKbDraft({
            dest: pseudoDest,
            fixedWikidataQid: c.qid,
            sources,
            onLog: (m) => {
              job.logs.push(`[${c.code}] ${m}`);
              if (job.logs.length > 400) job.logs.splice(0, job.logs.length - 400);
            },
          });
          pseudoDest.name = draft.name || pseudoDest.name;
          const saved = await submitKbAuditDraft({
            dataSource: this.dataSource,
            dest: pseudoDest,
            draft,
            triggerType: 'manual',
            targetType: 'new_destination',
            destinationDraft: { code: c.code, name: pseudoDest.name, nameEn: c.nameEn, qid: c.qid },
          });
          job.audit_ids.push(saved.id);
        await this.tryAutoAfterCollect(saved.id, (msg) => job.logs.push(msg));
          job.logs.push(`[${c.code}] 已提交新建目的地审核单 v${saved.version}（候选 POI ${saved.payload.poiCandidates.length} 个）`);
        } catch (err) {
          job.logs.push(`[${c.code}] 抓取提交失败：${err instanceof Error ? err.message : String(err)}`);
        } finally {
          job.completed += 1;
        }
      }
      job.status = 'completed';
      job.current_target = null;
      job.finished_at = new Date().toISOString();
      job.logs.push(`全部完成：生成 ${job.audit_ids.length} 条新建目的地待审核记录（审核通过后建档，默认停用）`);
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      job.finished_at = new Date().toISOString();
    }
  }

  private async runCollectJob({
    job,
    targets,
    sources,
  }: {
    job: KbCollectJob;
    targets: Destination[];
    sources: KbSourceKey[];
  }): Promise<void> {
    try {
      for (const dest of targets) {
        job.current_target = dest.name;
        job.logs.push(`=== [${dest.code}] ${dest.name} 开始抓取 ===`);
        try {
          const draft = await collectKbDraft({
            dest,
            sources,
            onLog: (m) => {
              job.logs.push(`[${dest.code}] ${m}`);
              if (job.logs.length > 400) job.logs.splice(0, job.logs.length - 400);
            },
          });
          const saved = await submitKbAuditDraft({
            dataSource: this.dataSource,
            dest,
            draft,
            triggerType: 'manual',
          });
          job.audit_ids.push(saved.id);
        await this.tryAutoAfterCollect(saved.id, (msg) => job.logs.push(msg));
          job.logs.push(
            `[${dest.code}] 已提交审核单 v${saved.version}（字段变更 ${saved.payload.fieldChanges.length} 项，候选 POI ${saved.payload.poiCandidates.length} 个）`,
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          job.logs.push(`[${dest.code}] 提交失败：${msg}`);
          this.logger.warn(`collect destination ${dest.code} failed: ${msg}`);
        } finally {
          job.completed += 1;
        }
      }
      job.status = 'completed';
      job.current_target = null;
      job.finished_at = new Date().toISOString();
      job.logs.push(`全部完成：生成 ${job.audit_ids.length} 条待审核记录`);
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      job.finished_at = new Date().toISOString();
    }
  }

  collectStatus(jobId: string): KbCollectJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return job;
  }

  private async operatorName(operatorId?: string): Promise<string> {
    if (!operatorId) return 'admin';
    const u = await this.consoleUsers.findOneBy({ id: operatorId });
    return u?.username || 'admin';
  }

  async review({ id, dto, operatorId, operatorNameOverride, autoAuditReport }: { id: string; dto: KbReviewDto; operatorId?: string; operatorNameOverride?: string; autoAuditReport?: KbAuditEntity['auto_audit'] }) {
    const byName = operatorNameOverride || (await this.operatorName(operatorId));
    if (dto.decision === 'reject' && !dto.reject_reason?.trim()) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_REJECT_REASON_REQUIRED });
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const auditRepo = manager.getRepository(DestinationKbAudit);
      const audit = await auditRepo
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id', { id })
        .getOne();
      if (!audit) throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_FOUND });
      if (audit.audit_status !== KbAuditStatus.pendingReview) {
        throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_PENDING });
      }

      const now = new Date();
      if (dto.decision === 'reject') {
        audit.audit_status = KbAuditStatus.reviewRejected;
        audit.reject_reason = dto.reject_reason!.trim();
        audit.audit_by_id = operatorId || null;
        audit.audit_by_name = byName;
        audit.audit_time = now;
        audit.audit_remark = dto.remark || null;
      if (autoAuditReport) audit.auto_audit = autoAuditReport;
        return auditRepo.save(audit);
      }

      const destRepo = manager.getRepository(Destination);
      const attrRepo = manager.getRepository(Attraction);
      let dest = audit.destination_id
        ? await destRepo.findOneBy({ id: audit.destination_id })
        : await destRepo.findOneBy({ code: audit.destination_code });

      const payload = audit.payload;
      const whitelist = payload.applyWhitelist || {};
      const allChangeFields = (payload.fieldChanges || []).map((c) => c.field);
      const selectedFields = Array.isArray(dto.selected_fields) ? dto.selected_fields : allChangeFields;
      const updatedFields: string[] = [];
      let createdDestinationId: string | undefined;

      if (audit.target_type === 'new_destination' && !dest) {
        // 新建目的地建档：默认 enabled=false（待运营补签证等人工字段后再上架），visa 永远置空不伪造；只写审核人勾选的字段
        const draftInfo = payload.destinationDraft;
        const baseKeywords = Array.from(
          new Set([
            draftInfo?.nameEn,
            audit.destination_name,
            ...(selectedFields.includes('keywords') ? whitelist.keywordsToAppend || [] : []),
          ].filter(Boolean) as string[]),
        );
        const rainyToWrite = selectedFields.includes('rainy_months') ? whitelist.rainyMonths || [] : [];
        const fxToWrite = selectedFields.includes('fx_tip') ? whitelist.fxTip : undefined;
        const destGeo = await this.codeDict.enrichDestinationGeo(audit.destination_code);
        const created = await destRepo.save(
          destRepo.create({
            ...destGeo,
            code: audit.destination_code,
            name: audit.destination_name,
            keywords: baseKeywords,
            iso2: '',
            continent_code: '',
            subregion_code: '',
            geo_rule: '',
            rainy_months: rainyToWrite,
            budget_base: { flightCny: 3000, spareCny: 1000 },
            visa: [],
            landing: [],
            tips: fxToWrite ? [fxToWrite] : [],
            hotels: [],
            packing: [],
            countdown: [],
            source_meta: payload.provenance || {},
            enabled: false,
          }),
        );
        dest = created;
        audit.destination_id = created.id;
        createdDestinationId = created.id;
        if (rainyToWrite.length) updatedFields.push('rainy_months');
        if (fxToWrite) updatedFields.push('fx_tip');
        if (selectedFields.includes('keywords') && (whitelist.keywordsToAppend || []).length) {
          updatedFields.push('keywords');
        }
      }
      if (!dest) throw new CodedError({ code: ErrorCode.KB_AUDIT_DESTINATION_MISSING });

      if (!createdDestinationId && selectedFields.includes('rainy_months') && whitelist.rainyMonths?.length) {
        dest.rainy_months = whitelist.rainyMonths;
        updatedFields.push('rainy_months');
      }
      if (!createdDestinationId && selectedFields.includes('fx_tip') && whitelist.fxTip) {
        const tips = (dest.tips || []).filter((t) => !/汇率|货币与汇率|exchange rate/i.test(t.label));
        dest.tips = [...tips, whitelist.fxTip];
        updatedFields.push('fx_tip');
      }
      if (!createdDestinationId && selectedFields.includes('keywords') && whitelist.keywordsToAppend?.length) {
        dest.keywords = Array.from(new Set([...(dest.keywords || []), ...whitelist.keywordsToAppend]));
        updatedFields.push('keywords');
      }
      // 溯源信息随审核通过合并，但绝不触碰 visa / geoRule / hotels 等人工字段
      dest.source_meta = { ...(dest.source_meta || {}), ...(payload.provenance || {}) };
      await destRepo.save(dest);

      const poiCandidates = payload.poiCandidates || [];
      const defaultPoiKeys = poiCandidates.filter((p) => !p.alreadyExists).map((p) => p.key);
      const selectedPoiKeys = Array.isArray(dto.selected_poi_keys) ? dto.selected_poi_keys : defaultPoiKeys;
      let createdAttractions = 0;
      let skippedAttractions = 0;

      for (const c of poiCandidates) {
        if (!selectedPoiKeys.includes(c.key)) continue;
        const exists =
          (await attrRepo.findOneBy({ code: c.code })) ||
          (await attrRepo.findOneBy({ destination_code: dest.code, name: c.name.slice(0, 160) }));
        if (exists) {
          skippedAttractions += 1;
          continue;
        }
        const poiNorm = await this.codeDict.normalizeAttractionInput({
          destination_code: dest.code,
          category: c.category,
          name: c.name,
        });
        await attrRepo.save(
          attrRepo.create({
            code: c.code,
            destination_code: dest.code,
            region_code: '',
            name: c.name.slice(0, 160),
            category: (poiNorm.data.category || 'other').slice(0, 64),
            summary: (c.summary || '').slice(0, 600),
            recommended_min: 120,
            tags: c.tags || [],
            lat: c.lat ?? null,
            lng: c.lng ?? null,
            opening_hours: '',
            source_url: (c.sourceUrl || '').slice(0, 512),
            source_meta: c.sourceMeta as Attraction['source_meta'],
            enabled: true,
            sort_order: 100,
          }),
        );
        createdAttractions += 1;
      }

      audit.audit_status = KbAuditStatus.approved;
      audit.review_selections = { fields: selectedFields, poi_keys: selectedPoiKeys };
      audit.apply_result = {
        ...(createdDestinationId ? { created_destination_id: createdDestinationId } : {}),
        updated_fields: updatedFields,
        created_attractions: createdAttractions,
        skipped_attractions: skippedAttractions,
        applied_at: now.toISOString(),
      };
      audit.audit_by_id = operatorId || null;
      audit.audit_by_name = byName;
      audit.audit_time = now;
      audit.audit_remark = dto.remark || null;
      audit.reject_reason = null;
      if (autoAuditReport) audit.auto_audit = autoAuditReport;
      return auditRepo.save(audit);
    });

    // 事务提交后刷新 C 端目的地缓存
    if (result.audit_status === KbAuditStatus.approved) {
      await this.destinationCache.invalidate();
    }
    return result;
  }

  async remove({ id }: { id: string }) {
    const row = await this.audits.findOneBy({ id });
    if (!row) throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_FOUND });
    if (row.audit_status === KbAuditStatus.pendingReview) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_PENDING });
    }
    await this.audits.delete({ id });
    return { id };
  }
  // ---------------- 自动审核 ----------------

  async autoAuditConfig() {
    return this.autoAudit.getConfigView();
  }

  async updateAutoAuditConfig(dto: KbAutoAuditConfigDto) {
    return this.autoAudit.updateConfig(dto);
  }

  /** 对单条待审核记录执行自动审核（mode: rule_only / rule_ai），按判定自动通过或预写推荐勾选 */
  async runAutoAuditOne({ id, dto, operatorId, allowAutoApply = true }: { id: string; dto?: KbAutoAuditRunDto; operatorId?: string; allowAutoApply?: boolean }) {
    const row = await this.details(id);
    if (row.audit_status !== KbAuditStatus.pendingReview) {
      throw new CodedError({ code: ErrorCode.KB_AUDIT_NOT_PENDING });
    }
    const cfg = await this.autoAudit.getConfig();
    const report = await this.autoAudit.analyzeOne({ id, modeOverride: dto?.mode, allowAutoApply });

    if (report.decision === 'auto_approved' && allowAutoApply && cfg.mode !== 'off') {
      try {
        const byName = report.mode === 'rule_ai' ? '规则+AI辅助自动审核' : '规则自动审核';
        const saved = await this.review({
          id,
          dto: {
            decision: 'approve',
            selected_fields: report.recommendedFields,
            selected_poi_keys: report.recommendedPoiKeys,
            remark: `[自动审核] ${report.summary}`,
          },
          operatorId,
          operatorNameOverride: byName,
          autoAuditReport: { ...report, autoApplied: true } as KbAuditEntity['auto_audit'],
        });
        return saved;
      } catch (err) {
        const code = (err as { code?: string })?.code || (err as { response?: { code?: string } })?.response?.code;
        if (code === ErrorCode.KB_AUDIT_NOT_PENDING || (err as { status?: number })?.status === 409) {
          // 人工抢先处理，不重复执行
          return this.details(id);
        }
        throw err;
      }
    }
    // 预审 / 预勾选（含自动关闭或仅建议）：刷新 entity 返回
    return this.details(id);
  }

  /** 启动批量自动审核后台任务 */
  async startAutoAuditBatch({ dto }: { dto: KbAutoAuditBatchDto }) {
    const jobId = randomUUID();
    const limit = Math.min(200, Math.max(1, dto.limit || 50));
    const pendingRows = await this.audits.find({
      where: { audit_status: KbAuditStatus.pendingReview },
      order: { created_at: 'ASC' },
      take: limit,
      select: ['id', 'destination_name', 'version'],
    });
    const job: { job_id: string; status: 'running' | 'completed' | 'failed'; total: number; completed: number; auto_approved: number; suggested: number; failed: number; logs: string[]; error: string | null; started_at: string; finished_at: string | null } = {
      job_id: jobId,
      status: 'running',
      total: pendingRows.length,
      completed: 0,
      auto_approved: 0,
      suggested: 0,
      failed: 0,
      logs: [] as string[],
      error: null as string | null,
      started_at: new Date().toISOString(),
      finished_at: null as string | null,
    };
    this.autoJobs.set(jobId, job);
    if (this.autoJobs.size > 20) {
      const oldest = this.autoJobs.keys().next().value;
      if (oldest) this.autoJobs.delete(oldest);
    }

    void (async () => {
      for (const r of pendingRows) {
        try {
          const res = await this.runAutoAuditOne({ id: r.id, dto: { mode: dto.mode } });
          if (res.audit_status === KbAuditStatus.approved) {
            job.auto_approved += 1;
            job.logs.push(`自动通过：${r.destination_name} v${r.version}`);
          } else {
            job.suggested += 1;
            job.logs.push(`已生成预勾选建议（转人工一键确认）：${r.destination_name} v${r.version}`);
          }
        } catch (err) {
          job.failed += 1;
          const msg = err instanceof Error ? err.message : String(err);
          job.logs.push(`处理失败 ${r.destination_name}：${msg}`);
          this.logger.warn(`autoAudit batch item ${r.id} failed: ${msg}`);
        }
        job.completed += 1;
      }
      job.status = 'completed';
      job.finished_at = new Date().toISOString();
    })();

    return { job_id: jobId };
  }

  autoAuditBatchStatus(jobId: string) {
    const job = this.autoJobs.get(jobId);
    if (!job) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return job;
  }

  /** 抓取提交后钩子：读取热配开关，自动审核或仅写预审报告 */
  private async tryAutoAfterCollect(id: string, pushLog: (msg: string) => void) {
    try {
      const cfg = await this.autoAudit.getConfig();
      if (cfg.mode === 'off' || !cfg.autoAfterCollect) return;
      await this.runAutoAuditOne({ id, dto: { mode: cfg.mode }, allowAutoApply: true });
      const row = await this.details(id);
      pushLog(
        row.audit_status === KbAuditStatus.approved
          ? '自动审核已通过（默认安全策略放行并写入）'
          : '自动审核预审已生成推荐勾选（需人工确认）',
      );
    } catch (err) {
      pushLog(`自动审核跳过（不影响人工审核）：${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

