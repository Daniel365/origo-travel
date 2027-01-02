import { DataSource } from 'typeorm';
import {
  DestinationKbAudit,
  KbAuditPayload,
  KbAuditStatus,
} from '../entities/kbAudit.entity';
import { Destination } from '../entities/destination.entity';
import { Attraction } from '../entities/attraction.entity';
import {
  buildPoiCode,
  KbDraft,
  normalizePoiCategory,
} from './kbCollect';

function fmtVal(v: unknown): string {
  if (v === undefined || v === null || v === '') return '（空）';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** 计算字段变更对比（仅展示有差异或新增值的项）。 */
export function buildKbFieldChanges(dest: Destination, draft: KbDraft): KbAuditPayload['fieldChanges'] {
  const changes: KbAuditPayload['fieldChanges'] = [];
  const w = draft.applyWhitelist;
  if (w.rainyMonths?.length) {
    const cur = dest.rainy_months || [];
    if (fmtVal([...cur].sort()) !== fmtVal([...w.rainyMonths].sort())) {
      changes.push({ field: 'rainy_months', label: '雨季月份', currentValue: cur, proposedValue: w.rainyMonths });
    }
  }
  if (w.fxTip) {
    const oldFx = (dest.tips || []).find((t) => /汇率|货币与汇率|exchange rate/i.test(t.label));
    if (!oldFx || oldFx.value !== w.fxTip.value) {
      changes.push({
        field: 'fx_tip',
        label: '货币与汇率提示（tips）',
        currentValue: oldFx ? `${oldFx.label}：${oldFx.value}` : '（无汇率提示）',
        proposedValue: `${w.fxTip.label}：${w.fxTip.value}`,
      });
    }
  }
  if (w.keywordsToAppend?.length) {
    changes.push({
      field: 'keywords',
      label: '目的地英文/别名关键词（追加并集）',
      currentValue: dest.keywords || [],
      proposedValue: Array.from(new Set([...(dest.keywords || []), ...w.keywordsToAppend])),
    });
  }
  return changes;
}

/** 提交草稿到审核表：同一事务内作废该目的地旧的 pending_review，版本号 +1。 */
export async function submitKbAuditDraft({
  dataSource,
  dest,
  draft,
  triggerType,
  targetType = 'existing_destination',
  destinationDraft,
}: {
  dataSource: DataSource;
  dest: Destination;
  draft: KbDraft;
  triggerType: 'manual' | 'cli';
  targetType?: 'existing_destination' | 'new_destination';
  destinationDraft?: KbAuditPayload['destinationDraft'];
}): Promise<DestinationKbAudit> {
  const freshDest =
    targetType === 'new_destination'
      ? ({ ...dest, id: dest.id || '', rainy_months: [], tips: [], keywords: dest.keywords || [] } as Destination)
      : await dataSource.getRepository(Destination).findOneByOrFail({ id: dest.id });
  const rawPois = draft.raw.poiCandidates || [];
  const attractionRepo = dataSource.getRepository(Attraction);

  const poiCandidates: KbAuditPayload['poiCandidates'] = [];
  for (const p of rawPois) {
    const code = buildPoiCode(freshDest.code, p);
    const name = p.name.slice(0, 160);
    const existing =
      (await attractionRepo.findOneBy({ code })) ||
      (await attractionRepo.findOneBy({ destination_code: freshDest.code, name }));
    poiCandidates.push({
      key: code,
      code,
      name,
      category: normalizePoiCategory(p.category),
      summary: p.summaryDraft,
      lat: p.lat ?? null,
      lng: p.lng ?? null,
      tags: p.nameEn ? [p.nameEn] : [],
      sourceUrl: p.sourceUrl || '',
      sourceType: p.osmType === 'wikidata' ? 'wikidata' : 'osm',
      sourceMeta: {
        [p.osmType === 'wikidata' ? 'wikidata' : 'osm']: {
          source: p.osmType === 'wikidata' ? 'Wikidata SPARQL（CC0）' : 'OpenStreetMap / Overpass（ODbL）',
          sourceUrl: p.sourceUrl || '',
          fetchedAt: draft.generatedAt,
          note: p.osmType === 'wikidata' ? `Wikidata ${p.wikidataQid || ''}` : `OSM ${p.osmKey}`,
        },
      },
      alreadyExists: Boolean(existing),
    });
  }

  const fieldChanges = buildKbFieldChanges(freshDest, draft);
  const payload: KbAuditPayload = {
    ...(destinationDraft ? { destinationDraft } : {}),
    fieldChanges,
    applyWhitelist: draft.applyWhitelist,
    poiCandidates,
    provenance: draft.provenance,
    reference: {
      wikivoyageSections: draft.raw.wikivoyage?.sections,
      wikivoyageSourceUrl: draft.raw.wikivoyage?.sourceUrl,
      wikipediaTitle: draft.raw.wikipedia?.title,
      wikipediaExtract: draft.raw.wikipedia?.extract,
      wikipediaSourceUrl: draft.raw.wikipedia?.sourceUrl,
    },
    errors: draft.errors,
  };

  return dataSource.transaction(async (manager) => {
    const auditRepo = manager.getRepository(DestinationKbAudit);
    const scopeWhere =
      targetType === 'new_destination'
        ? { target_type: 'new_destination' as const, destination_code: freshDest.code }
        : { destination_id: freshDest.id };
    const last = await auditRepo.findOne({
      where: scopeWhere,
      order: { version: 'DESC' },
    });
    const nextVersion = (last?.version || 0) + 1;
    await auditRepo.update(
      { ...scopeWhere, audit_status: KbAuditStatus.pendingReview },
      {
        audit_status: KbAuditStatus.canceled,
        audit_remark: `被新版本 v${nextVersion} 抓取提交自动作废`,
        audit_time: new Date(),
      },
    );
    const row = auditRepo.create({
      target_type: targetType,
      destination_id: targetType === 'new_destination' ? null : freshDest.id,
      destination_code: freshDest.code,
      destination_name: freshDest.name,
      audit_status: KbAuditStatus.pendingReview,
      version: nextVersion,
      trigger_type: triggerType,
      sources: draft.sources,
      payload,
    });
    return auditRepo.save(row);
  });
}
