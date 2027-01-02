import type { KbAutoAuditReport } from '../kb/kbAutoAudit';
import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 对齐 shen-quan AppUserProfileAuditStatusEnum 四态状态机。 */
export enum KbAuditStatus {
  pendingReview = 'pending_review',
  approved = 'approved',
  reviewRejected = 'review_rejected',
  canceled = 'canceled',
}

export interface KbAuditFieldChange {
  field: string;
  label: string;
  currentValue: unknown;
  proposedValue: unknown;
}

export interface KbAuditPoiCandidate {
  key: string;
  code: string;
  name: string;
  category: string;
  summary: string;
  lat: number | null;
  lng: number | null;
  tags: string[];
  sourceUrl: string;
  sourceType: 'wikidata' | 'osm';
  sourceMeta: Record<string, unknown>;
  alreadyExists: boolean;
}

export interface KbDestinationDraftInfo {
  code: string;
  name: string;
  nameEn: string;
  qid?: string;
}

export interface KbAuditPayload {
  destinationDraft?: KbDestinationDraftInfo;
  fieldChanges: KbAuditFieldChange[];
  applyWhitelist: {
    rainyMonths?: number[];
    fxTip?: { label: string; value: string };
    keywordsToAppend?: string[];
  };
  poiCandidates: KbAuditPoiCandidate[];
  provenance: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;
  reference: {
    wikivoyageSections?: Record<string, string>;
    wikivoyageSourceUrl?: string;
    wikipediaTitle?: string;
    wikipediaExtract?: string;
    wikipediaSourceUrl?: string;
  };
  errors: string[];
}

export interface KbAuditReviewSelections {
  fields: string[];
  poi_keys: string[];
}

export interface KbAuditApplyResult {
  created_destination_id?: string;
  updated_fields: string[];
  created_attractions: number;
  skipped_attractions: number;
  applied_at: string;
}

@Entity({ name: DbNameEnum.destinationKbAudit })
export class DestinationKbAudit extends BaseEntity {
  /** existing_destination=已有目的地校对补全 / new_destination=发现新目的地抓取建档 */
  @Column({ type: 'varchar', length: 32, default: 'existing_destination' })
  @Index()
  target_type: 'existing_destination' | 'new_destination';

  @Column({ type: 'uuid', nullable: true })
  @Index()
  destination_id: string | null;

  @Column({ type: 'varchar', length: 64 })
  @Index()
  destination_code: string;

  @Column({ type: 'varchar', length: 128 })
  destination_name: string;

  @Column({ type: 'varchar', length: 20, default: KbAuditStatus.pendingReview })
  @Index()
  audit_status: KbAuditStatus;

  @Column({ type: 'integer', default: 1 })
  version: number;

  /** manual = 管理端发起；cli = pnpm kb:sync 提交 */
  @Column({ type: 'varchar', length: 20, default: 'manual' })
  trigger_type: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  sources: string[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: KbAuditPayload;

  @Column({ type: 'jsonb', nullable: true })
  review_selections: KbAuditReviewSelections | null;

  @Column({ type: 'jsonb', nullable: true })
  apply_result: KbAuditApplyResult | null;

  /** 规则 / AI 自动审核预审与执行报告（JSONB 内 camelCase，HTTP 出口转 snake_case） */
  @Column({ name: 'auto_audit', type: 'jsonb', nullable: true })
  auto_audit: KbAutoAuditReport | null;

  @Column({ type: 'uuid', nullable: true })
  audit_by_id: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  audit_by_name: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  audit_time: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reject_reason: string | null;

  @Column({ type: 'text', nullable: true })
  audit_remark: string | null;
}
