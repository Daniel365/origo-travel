import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CodeDictionaryService, Country, PageQuery } from '@travel/middleground';
import { Repository } from 'typeorm';
import { CountryUpsertDto } from './geo.dto';

@ApiTags('countries')
@Controller('geo/countries')
export class GeoCountriesController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(Country) private readonly countries: Repository<Country>,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  list(@Query() query: PageQuery & { continent_code?: string }) {
    return this.codeDict.listCountries({
      keyword: query.keyword,
      continent_code: query.continent_code,
      page: Number(query.page || 1),
      page_size: Number(query.page_size || query.pageSize || 50),
    });
  }

  @Get('options')
  @ApiOperation({ operationId: 'options' })
  options(@Query('continent_code') continentCode?: string) {
    return this.codeDict.countryOptions(continentCode);
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  async details(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.countries.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.COUNTRY_NOT_FOUND });
    return row;
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  async create(@Body() dto: CountryUpsertDto) {
    const payload = await this.codeDict.countryPayload(dto as unknown as Record<string, unknown>);
    const code = payload.code as string;
    const iso2 = payload.iso2 as string;
    const exists = await this.countries.findOne({ where: [{ code }, { iso2 }] });
    if (exists) throw new CodedError({ code: ErrorCode.DICT_GROUP_EXISTS, data: { message: '国家 code 或 ISO2 已存在' } });
    const saved = await this.countries.save(this.countries.create({ ...payload, source: 'manual', enabled: payload.enabled ?? true }));
    this.codeDict.invalidateCache();
    return saved;
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CountryUpsertDto) {
    const row = await this.countries.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.COUNTRY_NOT_FOUND });
    if (dto.code && dto.code.trim().toLowerCase() !== row.code) {
      throw new CodedError({ code: ErrorCode.COUNTRY_CODE_IMMUTABLE });
    }
    const patch = await this.codeDict.countryPayload({ ...dto, code: row.code, iso2: dto.iso2 || row.iso2 }, true);
    const { code: _c, iso2: _i, ...mutable } = patch;
    void _c; void _i;
    Object.assign(row, mutable, { iso2: row.iso2 });
    const saved = await this.countries.save(row);
    this.codeDict.invalidateCache();
    return saved;
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.countries.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.COUNTRY_NOT_FOUND });
    await this.countries.delete({ id });
    this.codeDict.invalidateCache();
    return { id };
  }
}
