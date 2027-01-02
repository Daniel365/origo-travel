import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CodeDictionaryService, UnresolvedCode } from '@travel/middleground';
import { Repository } from 'typeorm';
import { GeoSyncDto, RescanDto, ResolveUnresolvedDto } from './geo.dto';

@ApiTags('codeGovernance')
@Controller('code-governance')
export class CodeGovernanceController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(UnresolvedCode) private readonly unresolvedRepo: Repository<UnresolvedCode>,
  ) {}

  @Get('overview')
  @ApiOperation({ operationId: 'overview', summary: '字典/国家/城市/映射/未识别编码总览计数' })
  overview() {
    return this.codeDict.getOverview();
  }

  @Get('stats')
  @ApiOperation({ operationId: 'stats', summary: '按大洲/国家/类别/主题的标准编码统计（全为 code，可直接做透视表）' })
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  @ApiQuery({ name: 'country_code', required: false, type: String })
  stats(@Query('continent_code') continentCode?: string, @Query('country_code') countryCode?: string) {
    return this.codeDict.getStats({ continent_code: continentCode, country_code: countryCode });
  }

  @Post('sync-geonames')
  @HttpCode(200)
  @ApiOperation({ operationId: 'syncGeoNames', summary: '从 GeoNames 同步全球国家库与城市库（默认拉重点国家，all=true 拉全部主权国家）' })
  syncGeoNames(@Body() dto: GeoSyncDto) {
    return this.codeDict.syncGeoNames(dto);
  }

  @Post('rescan')
  @HttpCode(200)
  @ApiOperation({ operationId: 'rescan', summary: '存量重扫与归一：回填 destination/景点/路线/圈子的标准 code 与城市关联，未知值登记 unresolved' })
  rescan(@Body() dto: RescanDto) {
    return this.codeDict.rescanAndNormalize({ limit: dto.limit });
  }

  @Post('seed')
  @HttpCode(200)
  @ApiOperation({ operationId: 'seed', summary: '幂等补齐内置字典分组与字典项种子及内置城市别名映射' })
  seed() {
    return this.codeDict.ensureDictSeeds();
  }

  @Get('unresolved/list')
  @ApiOperation({ operationId: 'unresolvedList', summary: '未识别编码/别名列表（hit_count 降序）' })
  @ApiQuery({ name: 'biz_type', required: false, type: String })
  @ApiQuery({ name: 'resolved', required: false, type: Boolean })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  unresolvedList(@Query() query: { biz_type?: string; resolved?: string | boolean; keyword?: string; page?: number; page_size?: number }) {
    return this.codeDict.listUnresolvedCodes({
      biz_type: query.biz_type,
      status: query.resolved === undefined || query.resolved === '' ? undefined : query.resolved === true || query.resolved === 'true' ? 'resolved' : 'pending',
      keyword: query.keyword,
      page: Number(query.page || 1),
      page_size: Number(query.page_size || 50),
    });
  }

  @Get('unresolved/details/:id')
  @ApiOperation({ operationId: 'unresolvedDetails' })
  async unresolvedDetails(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.unresolvedRepo.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.UNRESOLVED_CODE_NOT_FOUND });
    return row;
  }

  @Post('unresolved/resolve/:id')
  @HttpCode(200)
  @ApiOperation({ operationId: 'resolveUnresolved', summary: '把未识别编码收敛到标准 code（自动写别名映射 + 可选批量回刷存量行）' })
  resolveUnresolved(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveUnresolvedDto) {
    return this.codeDict.resolveUnresolvedEntry({ id, ...dto });
  }
}
