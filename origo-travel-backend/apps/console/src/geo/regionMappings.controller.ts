import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CodeDictionaryService, PageQuery, RegionMapping } from '@travel/middleground';
import { Repository } from 'typeorm';
import { RegionMappingUpsertDto } from './geo.dto';

@ApiTags('regionMappings')
@Controller('region-mappings')
export class RegionMappingsController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(RegionMapping) private readonly mappings: Repository<RegionMapping>,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'target_kind', required: false, type: String })
  @ApiQuery({ name: 'target_code', required: false, type: String })
  list(@Query() query: PageQuery & { target_kind?: string; target_code?: string }) {
    return this.codeDict.listRegionMappings({
      keyword: query.keyword,
      target_kind: query.target_kind,
      
      page: Number(query.page || 1),
      page_size: Number(query.page_size || query.pageSize || 50),
    });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  async details(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.mappings.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.REGION_MAPPING_NOT_FOUND });
    return row;
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  async create(@Body() dto: RegionMappingUpsertDto) {
    const kind = dto.target_kind === 'city' ? 'city' : 'country';
    await this.codeDict.normalizeRegionAlias(dto.source_key.trim(), kind, dto.target_code.trim(), dto.remark || '');
    if (dto.enabled === false || dto.source_type) {
      await this.mappings.update(
        { source_key: dto.source_key.trim() },
        { enabled: dto.enabled ?? true, ...(dto.source_type ? { source_type: dto.source_type } : {}) },
      );
      this.codeDict.invalidateCache();
    }
    return this.mappings.findOne({ where: { source_key: dto.source_key.trim(), target_kind: kind, target_code: dto.target_code.trim() } });
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RegionMappingUpsertDto) {
    const row = await this.mappings.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.REGION_MAPPING_NOT_FOUND });
    Object.assign(row, {
      source_key: (dto.source_key || row.source_key).trim(),
      source_type: dto.source_type || row.source_type,
      target_kind: dto.target_kind || row.target_kind,
      target_code: (dto.target_code || row.target_code).trim(),
      enabled: dto.enabled ?? row.enabled,
      remark: dto.remark ?? row.remark,
    });
    const saved = await this.mappings.save(row);
    this.codeDict.invalidateCache();
    return saved;
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.mappings.delete({ id });
    this.codeDict.invalidateCache();
    return { id };
  }
}
