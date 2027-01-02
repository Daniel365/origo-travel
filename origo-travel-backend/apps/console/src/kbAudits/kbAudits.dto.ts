import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { PageQueryDto } from '@travel/middleground';
import { KbAuditStatus } from '@travel/middleground';

export class KbAuditListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: KbAuditStatus, description: '审核状态：pending_review/approved/review_rejected/canceled' })
  @IsOptional()
  @IsIn(['pending_review', 'approved', 'review_rejected', 'canceled'])
  status?: KbAuditStatus;

  @ApiPropertyOptional({ description: '关联目的地 UUID' })
  @IsOptional()
  @IsString()
  destination_id?: string;

  @ApiPropertyOptional({ description: '目的地编码（如 malaysia）' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  destination_code?: string;

  @ApiPropertyOptional({ description: '目标类型筛选：existing_destination/new_destination' })
  @IsOptional()
  @IsIn(['existing_destination', 'new_destination'])
  target_type?: string;
}

export class KbCollectDto {
  @ApiPropertyOptional({ enum: ['existing', 'discover'], description: '抓取模式：existing=已有目的地补全/校对；discover=按关键词发现新国家目的地并抓取入库候选', default: 'existing' })
  @IsOptional()
  @IsIn(['existing', 'discover'])
  mode?: 'existing' | 'discover';

  @ApiPropertyOptional({ description: 'discover 模式必填：国家名或地区关键词（如「泰国」「东南亚」「欧洲」）' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @ApiPropertyOptional({ description: 'discover 模式单次最多发现的新目的地数量（1-8，默认 3）', default: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  limit?: number;

  @ApiPropertyOptional({ description: '目标目的地编码列表；不传或空数组表示全部启用目的地', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  destination_codes?: string[];

  @ApiPropertyOptional({ description: '抓取数据源列表；不传用默认源', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  sources?: string[];

  @ApiPropertyOptional({ description: '是否采集 POI 候选景点（false 时剔除 poi/osm 源）' })
  @IsOptional()
  @IsBoolean()
  include_pois?: boolean;
}

export class KbReviewDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject';

  @ApiPropertyOptional({ description: '拒绝原因（decision=reject 时必填）' })
  @IsOptional()
  @IsString()
  @Length(1, 500)
  reject_reason?: string;

  @ApiPropertyOptional({ description: '审核备注（选填）' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remark?: string;

  @ApiPropertyOptional({ description: '本次通过采纳的字段列表（默认采纳全部 fieldChanges 字段）', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selected_fields?: string[];

  @ApiPropertyOptional({ description: '本次通过入库的候选 POI key 列表（默认全部未入库候选）', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selected_poi_keys?: string[];
}


export class KbAutoAuditConfigDto {
  @ApiPropertyOptional({ enum: ['off', 'rule_only', 'rule_ai'], description: '自动审核模式：off 关闭（默认关闭全自动但可手动预审）/rule_only 纯规则（默认）/rule_ai 规则+AI' })
  @IsOptional()
  @IsIn(['off', 'rule_only', 'rule_ai'])
  mode?: 'off' | 'rule_only' | 'rule_ai';

  @ApiPropertyOptional({ description: '抓取生成审核单后是否立即触发自动审核' })
  @IsOptional()
  @IsBoolean()
  auto_after_collect?: boolean;

  @ApiPropertyOptional({ description: '已有目的地补全单是否允许自动通过（仅白名单字段与去重 POI）' })
  @IsOptional()
  @IsBoolean()
  auto_approve_existing?: boolean;

  @ApiPropertyOptional({ description: '新建国家审核单是否允许自动通过建档（仍保持 enabled=false 且 visa 为空）' })
  @IsOptional()
  @IsBoolean()
  auto_approve_new_destination?: boolean;

  @ApiPropertyOptional({ minimum: 0.5, maximum: 1, description: '自动通过所需最低置信度（0.5~1，默认 0.85）' })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(1)
  auto_approve_threshold?: number;
}

export class KbAutoAuditRunDto {
  @ApiPropertyOptional({ enum: ['rule_only', 'rule_ai'], description: '本次运行模式覆盖；不传则用全局配置' })
  @IsOptional()
  @IsIn(['rule_only', 'rule_ai'])
  mode?: 'rule_only' | 'rule_ai';
}

export class KbAutoAuditBatchDto {
  @ApiPropertyOptional({ enum: ['rule_only', 'rule_ai'], description: '批量审核模式覆盖；不传则用全局配置' })
  @IsOptional()
  @IsIn(['rule_only', 'rule_ai'])
  mode?: 'rule_only' | 'rule_ai';

  @ApiPropertyOptional({ minimum: 1, maximum: 200, description: '最多处理多少条待审单，默认 50' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
