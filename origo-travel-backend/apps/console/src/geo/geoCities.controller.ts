import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { City, CodeDictionaryService, PageQuery } from '@travel/middleground';
import { Repository } from 'typeorm';
import { CityUpsertDto } from './geo.dto';

@ApiTags('cities')
@Controller('geo/cities')
export class GeoCitiesController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(City) private readonly cities: Repository<City>,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'country_code', required: false, type: String })
  @ApiQuery({ name: 'iso2', required: false, type: String })
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  list(@Query() query: PageQuery & { country_code?: string; iso2?: string; continent_code?: string }) {
    return this.codeDict.listCities({
      keyword: query.keyword,
      country_code: query.country_code,
      iso2: query.iso2,
      continent_code: query.continent_code,
      page: Number(query.page || 1),
      page_size: Number(query.page_size || query.pageSize || 50),
    });
  }

  @Get('search')
  @ApiOperation({ operationId: 'search', summary: '城市联想搜索（中文/英文/拼音/别名模糊匹配，返回 label-value 供下拉）' })
  @ApiQuery({ name: 'keyword', required: true, type: String })
  @ApiQuery({ name: 'country_code', required: false, type: String })
  @ApiQuery({ name: 'iso2', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  search(@Query('keyword') keyword: string, @Query('country_code') countryCode?: string, @Query('iso2') iso2?: string, @Query('limit') limit?: string) {
    return this.codeDict.searchCities({ keyword, country_code: countryCode, iso2, limit: Number(limit || 30) });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  async details(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.cities.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.CITY_NOT_FOUND });
    return row;
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  async create(@Body() dto: CityUpsertDto) {
    const payload = await this.codeDict.cityPayload(dto as unknown as Record<string, unknown>);
    const code = payload.code as string;
    const exists = await this.cities.findOne({ where: { code } });
    if (exists) throw new CodedError({ code: ErrorCode.CITY_CODE_EXISTS });
    const saved = await this.cities.save(this.cities.create({ ...payload, code, source: 'manual', geoname_id: payload.geoname_id || null }));
    this.codeDict.invalidateCache();
    return saved;
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CityUpsertDto) {
    const row = await this.cities.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.CITY_NOT_FOUND });
    const patch = await this.codeDict.cityPayload(dto as unknown as Record<string, unknown>, true);
    if (patch.code && patch.code !== row.code) throw new CodedError({ code: ErrorCode.COUNTRY_CODE_IMMUTABLE });
    Object.assign(row, patch, { code: row.code, geoname_id: patch.geoname_id ?? row.geoname_id });
    const saved = await this.cities.save(row);
    this.codeDict.invalidateCache();
    return saved;
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.cities.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.CITY_NOT_FOUND });
    await this.cities.delete({ id });
    this.codeDict.invalidateCache();
    return { id };
  }
}
