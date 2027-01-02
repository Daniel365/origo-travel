import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class KbAuditFieldChangeDto {
  @ApiProperty()
  field: string;

  @ApiProperty()
  label: string;

  @ApiProperty({ type: Object, nullable: true })
  current_value: unknown;

  @ApiProperty({ type: Object, nullable: true })
  proposed_value: unknown;
}

export class KbAuditFxTipDto {
  @ApiProperty()
  label: string;

  @ApiProperty()
  value: string;
}

export class KbAuditWhitelistDto {
  @ApiPropertyOptional({ type: [Number] })
  rainy_months?: number[];

  @ApiPropertyOptional({ type: KbAuditFxTipDto })
  fx_tip?: KbAuditFxTipDto;

  @ApiPropertyOptional({ type: [String] })
  keywords_to_append?: string[];
}

export class KbAuditPoiCandidateDto {
  @ApiProperty()
  key: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  summary: string;

  @ApiProperty({ type: Number, nullable: true })
  lat: number | null;

  @ApiProperty({ type: Number, nullable: true })
  lng: number | null;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  source_url: string;

  @ApiProperty({ enum: ['wikidata', 'osm'] })
  source_type: 'wikidata' | 'osm';

  @ApiProperty({ type: Object })
  source_meta: Record<string, unknown>;

  @ApiProperty()
  already_exists: boolean;
}

export class KbAuditProvenanceEntryDto {
  @ApiProperty()
  source: string;

  @ApiPropertyOptional()
  source_url?: string;

  @ApiProperty()
  fetched_at: string;

  @ApiPropertyOptional()
  note?: string;
}

export class KbAuditReferenceDto {
  @ApiPropertyOptional({ type: Object })
  wikivoyage_sections?: Record<string, string>;

  @ApiPropertyOptional()
  wikivoyage_source_url?: string;

  @ApiPropertyOptional()
  wikipedia_title?: string;

  @ApiPropertyOptional()
  wikipedia_extract?: string;

  @ApiPropertyOptional()
  wikipedia_source_url?: string;
}

export class KbDestinationDraftDto {
  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  name_en: string;

  @ApiPropertyOptional()
  qid?: string;
}

export class KbAuditPayloadDto {
  @ApiPropertyOptional({ type: KbDestinationDraftDto })
  destination_draft?: KbDestinationDraftDto;

  @ApiProperty({ type: [KbAuditFieldChangeDto] })
  field_changes: KbAuditFieldChangeDto[];

  @ApiProperty({ type: KbAuditWhitelistDto })
  apply_whitelist: KbAuditWhitelistDto;

  @ApiProperty({ type: [KbAuditPoiCandidateDto] })
  poi_candidates: KbAuditPoiCandidateDto[];

  @ApiProperty({ type: Object })
  provenance: Record<string, KbAuditProvenanceEntryDto>;

  @ApiProperty({ type: KbAuditReferenceDto })
  reference: KbAuditReferenceDto;

  @ApiProperty({ type: [String] })
  errors: string[];
}

export class KbAuditReviewSelectionsDto {
  @ApiProperty({ type: [String] })
  fields: string[];

  @ApiProperty({ type: [String] })
  poi_keys: string[];
}

export class KbAuditApplyResultDto {
  @ApiPropertyOptional({ description: '本次审核新建的目的地 ID（target_type=new_destination 且新建成功时返回）' })
  created_destination_id?: string;

  @ApiProperty({ type: [String] })
  updated_fields: string[];

  @ApiProperty()
  created_attractions: number;

  @ApiProperty()
  skipped_attractions: number;

  @ApiProperty()
  applied_at: string;
}

export class KbAutoAuditFieldDecisionDto {
  @ApiProperty()
  field: string;
  @ApiProperty()
  approve: boolean;
  @ApiProperty()
  reason: string;
}

export class KbAutoAuditPoiDecisionDto {
  @ApiProperty()
  key: string;
  @ApiProperty()
  name: string;
  @ApiProperty()
  keep: boolean;
  @ApiProperty()
  reason: string;
}

/** 注意：挂在 auto_audit 键下，HTTP 出口经 JsonbSnakeInterceptor 转为 snake_case，故此处声明 snake_case 属性与线上一致。 */
export class KbAutoAuditReportDto {
  @ApiProperty({ enum: ['rule_only', 'rule_ai'] })
  mode: 'rule_only' | 'rule_ai';
  @ApiProperty({ enum: ['auto_approved', 'suggested', 'skipped'] })
  decision: string;
  @ApiProperty()
  confidence: number;
  @ApiProperty()
  summary: string;
  @ApiProperty({ type: [String] })
  risks: string[];
  @ApiProperty({ type: [String] })
  recommended_fields: string[];
  @ApiProperty({ type: [String] })
  recommended_poi_keys: string[];
  @ApiProperty({ type: [KbAutoAuditFieldDecisionDto] })
  field_decisions: KbAutoAuditFieldDecisionDto[];
  @ApiProperty({ type: [KbAutoAuditPoiDecisionDto] })
  poi_decisions: KbAutoAuditPoiDecisionDto[];
  @ApiProperty({ nullable: true })
  model?: string;
  @ApiProperty({ nullable: true })
  ai_error?: string | null;
  @ApiProperty()
  elapsed_ms: number;
  @ApiProperty()
  checked_at: string;
  @ApiProperty()
  auto_applied: boolean;
}

export class KbAuditItemResponseDto {

  @ApiProperty()
  id: string;

  @ApiProperty()
  created_at: string;

  @ApiProperty()
  updated_at: string;

  @ApiProperty({ description: 'existing_destination / new_destination' })
  target_type: 'existing_destination' | 'new_destination';

  @ApiProperty({ nullable: true })
  destination_id: string | null;

  @ApiProperty()
  destination_code: string;

  @ApiProperty()
  destination_name: string;

  @ApiProperty()
  audit_status: string;

  @ApiProperty()
  version: number;

  @ApiProperty()
  trigger_type: string;

  @ApiProperty({ type: [String] })
  sources: string[];

  @ApiProperty({ type: KbAuditPayloadDto })
  payload: KbAuditPayloadDto;

  @ApiProperty({ type: KbAuditReviewSelectionsDto, nullable: true })
  review_selections: KbAuditReviewSelectionsDto | null;

  @ApiProperty({ type: KbAuditApplyResultDto, nullable: true })
  apply_result: KbAuditApplyResultDto | null;

  @ApiProperty({ nullable: true })
  audit_by_id: string | null;

  @ApiProperty({ nullable: true })
  audit_by_name: string | null;

  @ApiProperty({ nullable: true })
  audit_time: string | null;

  @ApiProperty({ nullable: true })
  reject_reason: string | null;

  @ApiProperty({ nullable: true })
  audit_remark: string | null;

  @ApiProperty({ type: KbAutoAuditReportDto, nullable: true })
  auto_audit: KbAutoAuditReportDto | null;
}

export class KbAuditPageResponseDto {
  @ApiProperty({ type: [KbAuditItemResponseDto] })
  list: KbAuditItemResponseDto[];

  @ApiProperty({ type: Object })
  page_info: { total: number; page: number; page_size: number };
}

export class KbAuditSummaryResponseDto {
  @ApiProperty()
  pending_review: number;

  @ApiProperty()
  approved: number;

  @ApiProperty()
  review_rejected: number;

  @ApiProperty()
  canceled: number;

  @ApiProperty()
  total: number;

  @ApiProperty({ type: [String] })
  pending_destination_ids: string[];
}

export class KbSourceOptionResponseDto {
  @ApiProperty()
  key: string;

  @ApiProperty()
  label: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  default_enabled: boolean;
}

export class KbCollectStartResponseDto {
  @ApiProperty()
  job_id: string;
}

export class KbCollectJobResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: ['running', 'completed', 'failed'] })
  status: 'running' | 'completed' | 'failed';

  @ApiProperty()
  total: number;

  @ApiProperty()
  completed: number;

  @ApiProperty({ nullable: true })
  current_target: string | null;

  @ApiProperty({ type: [String] })
  logs: string[];

  @ApiProperty({ type: [String] })
  audit_ids: string[];

  @ApiProperty({ nullable: true })
  error: string | null;

  @ApiProperty()
  started_at: string;

  @ApiProperty({ nullable: true })
  finished_at: string | null;
}

export class KbAuditDeletedResponseDto {
  @ApiProperty()
  id: string;
}


export class KbAutoAuditConfigViewDto {
  @ApiProperty({ enum: ['off', 'rule_only', 'rule_ai'] })
  mode: string;
  @ApiProperty()
  auto_after_collect: boolean;
  @ApiProperty()
  auto_approve_existing: boolean;
  @ApiProperty()
  auto_approve_new_destination: boolean;
  @ApiProperty()
  auto_approve_threshold: number;
  @ApiProperty({ description: '是否已在系统配置中启用可用的 OpenAI 模型与 api_key' })
  ai_configured: boolean;
}

export class KbAutoAuditBatchStartResponseDto {
  @ApiProperty()
  job_id: string;
}

export class KbAutoAuditBatchStatusDto {
  @ApiProperty()
  id: string;
  @ApiProperty({ enum: ['running', 'completed', 'failed'] })
  status: string;
  @ApiProperty()
  total: number;
  @ApiProperty()
  completed: number;
  @ApiProperty()
  auto_approved: number;
  @ApiProperty()
  suggested: number;
  @ApiProperty({ nullable: true })
  current_name: string | null;
  @ApiProperty({ type: [String] })
  logs: string[];
  @ApiProperty({ nullable: true })
  error: string | null;
  @ApiProperty()
  started_at: string;
  @ApiProperty({ nullable: true })
  finished_at: string | null;
}
