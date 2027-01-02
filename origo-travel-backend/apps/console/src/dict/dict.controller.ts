import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CodeDictionaryService, DictGroup, DictItem, PageQuery } from '@travel/middleground';
import { Repository } from 'typeorm';
import { DictGroupDto, DictItemDto } from './dict.dto';

function pageMeta(total: number, page: number, pageSize: number) {
  return { total, page, page_size: pageSize, page_count: Math.ceil(total / Math.max(pageSize, 1)) };
}

function pickGroupDto(dto: DictGroupDto): Partial<DictGroup> {
  return {
    code: dto.code,
    name: dto.name,
    description: dto.description ?? '',
    value_type: dto.value_type || 'string',
    enabled: dto.enabled ?? true,
    sort_order: dto.sort_order ?? 0,
  };
}

@ApiTags('dictGroups')
@Controller('dict')
export class DictGroupController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(DictGroup) private readonly groups: Repository<DictGroup>,
    @InjectRepository(DictItem) private readonly items: Repository<DictItem>,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  list(@Query() query: PageQuery) {
    return this.codeDict.listDictGroups({
      keyword: query.keyword,
      page: Number(query.page || 1),
      page_size: Number(query.page_size || query.pageSize || 50),
    });
  }

  @Get('options')
  @ApiOperation({ operationId: 'options', summary: '前端统一字典/国家下拉选项（一次拉齐 label-value 与分组）' })
  @ApiQuery({ name: 'groups', required: false, type: String, description: '逗号分隔分组 code，空则返回全部启用分组' })
  async options(@Query('groups') groups?: string) {
    const groupCodes = groups
      ? groups.split(',').map((s) => s.trim()).filter(Boolean)
      : null;
    const allGroups = await this.groups.find({ where: { enabled: true }, order: { sort_order: 'ASC' } });
    const targetGroups = groupCodes
      ? allGroups.filter((g) => groupCodes.includes(g.code))
      : allGroups;
    const itemsMap: Record<string, Array<Record<string, unknown>>> = {};
    for (const g of targetGroups) {
      const list = await this.codeDict.getGroupItems(g.code, true);
      itemsMap[g.code] = list.map((it) => ({
        label: it.name_zh || it.name_en || it.code,
        value: it.code,
        code: it.code,
        name_zh: it.name_zh,
        name_zh_hant: it.name_zh_hant,
        name_en: it.name_en,
        extra: it.extra,
      }));
    }
    const countries = await this.codeDict.countryOptions();
    return { groups: itemsMap, countries };
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  async details(@Param('id', ParseUUIDPipe) id: string) {
    const group = await this.groups.findOne({ where: { id } });
    if (!group) throw new CodedError({ code: ErrorCode.DICT_GROUP_NOT_FOUND });
    const itemCount = await this.items.count({ where: { group_code: group.code } });
    return { ...group, item_count: itemCount };
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  async create(@Body() dto: DictGroupDto) {
    const code = dto.code.trim();
    const exists = await this.groups.findOne({ where: { code } });
    if (exists) throw new CodedError({ code: ErrorCode.DICT_GROUP_EXISTS });
    const created = await this.groups.save(this.groups.create({ ...pickGroupDto(dto), code, builtin: false }));
    this.codeDict.invalidateCache();
    return created;
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DictGroupDto) {
    const group = await this.groups.findOne({ where: { id } });
    if (!group) throw new CodedError({ code: ErrorCode.DICT_GROUP_NOT_FOUND });
    if (dto.code && dto.code.trim() !== group.code) {
      throw new CodedError({ code: ErrorCode.COUNTRY_CODE_IMMUTABLE, data: { message: '字典分组 code 不可修改' } });
    }
    Object.assign(group, pickGroupDto(dto), { code: group.code, builtin: group.builtin });
    const saved = await this.groups.save(group);
    this.codeDict.invalidateCache();
    return saved;
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const group = await this.groups.findOne({ where: { id } });
    if (!group) throw new CodedError({ code: ErrorCode.DICT_GROUP_NOT_FOUND });
    if (group.builtin) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED, data: { message: '内置字典分组不可删除，可停用或编辑项' } });
    }
    await this.items.delete({ group_code: group.code });
    await this.groups.delete({ id });
    this.codeDict.invalidateCache();
    return { id };
  }
}

@ApiTags('dictItems')
@Controller('dict-items')
export class DictItemController {
  constructor(
    private readonly codeDict: CodeDictionaryService,
    @InjectRepository(DictGroup) private readonly groups: Repository<DictGroup>,
    @InjectRepository(DictItem) private readonly items: Repository<DictItem>,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiQuery({ name: 'group_code', required: false, type: String })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'all', required: false, type: Boolean, description: 'true 时不分页，一次返回全量匹配项（下拉用）' })
  list(@Query() query: PageQuery & { group_code?: string; all?: string | boolean }) {
    if (query.all === true || query.all === 'true') return this.listAll(query);
    return this.codeDict.listDictItems({
      group_code: query.group_code,
      keyword: query.keyword,
      page: Number(query.page || 1),
      page_size: Number(query.page_size || query.pageSize || 50),
    });
  }

  private async listAll(query: PageQuery & { group_code?: string }) {
    const qb = this.items.createQueryBuilder('i').orderBy('i.sort_order', 'ASC').addOrderBy('i.code', 'ASC');
    if (query.group_code) qb.andWhere('i.group_code = :g', { g: query.group_code });
    if (query.keyword) qb.andWhere('(i.code ILIKE :kw OR i.name_zh ILIKE :kw OR i.name_en ILIKE :kw)', { kw: `%${query.keyword}%` });
    const list = await qb.getMany();
    return { list, page_info: pageMeta(list.length, 1, Math.max(list.length, 1)) };
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  async details(@Param('id', ParseUUIDPipe) id: string) {
    const item = await this.items.findOne({ where: { id } });
    if (!item) throw new CodedError({ code: ErrorCode.DICT_ITEM_NOT_FOUND });
    return item;
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  async create(@Body() dto: DictItemDto) {
    const group = await this.groups.findOne({ where: { code: dto.group_code } });
    if (!group) throw new CodedError({ code: ErrorCode.DICT_GROUP_NOT_FOUND });
    const exists = await this.items.findOne({ where: { group_code: group.code, code: dto.code.trim() } });
    if (exists) throw new CodedError({ code: ErrorCode.DICT_ITEM_EXISTS });
    const saved = await this.items.save(this.items.create({
      ...dto,
      group_code: group.code,
      code: dto.code.trim(),
      value: dto.value || '',
      name_zh_hant: dto.name_zh_hant || '',
      name_en: dto.name_en || '',
      aliases: dto.aliases || [],
      extra: dto.extra || {},
      enabled: dto.enabled ?? true,
      sort_order: dto.sort_order ?? 100,
    }));
    this.codeDict.invalidateCache();
    return saved;
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DictItemDto) {
    const item = await this.items.findOne({ where: { id } });
    if (!item) throw new CodedError({ code: ErrorCode.DICT_ITEM_NOT_FOUND });
    if (dto.code && dto.code.trim() !== item.code) {
      throw new CodedError({ code: ErrorCode.COUNTRY_CODE_IMMUTABLE, data: { message: '字典项 code 不可修改（可改名称/别名）' } });
    }
    Object.assign(item, {
      group_code: item.group_code,
      code: item.code,
      value: dto.value ?? item.value,
      name_zh: dto.name_zh ?? item.name_zh,
      name_zh_hant: dto.name_zh_hant ?? item.name_zh_hant,
      name_en: dto.name_en ?? item.name_en,
      aliases: dto.aliases ?? item.aliases,
      extra: dto.extra ?? item.extra,
      enabled: dto.enabled ?? item.enabled,
      sort_order: dto.sort_order ?? item.sort_order,
    });
    const saved = await this.items.save(item);
    this.codeDict.invalidateCache();
    return saved;
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const item = await this.items.findOne({ where: { id } });
    if (!item) throw new CodedError({ code: ErrorCode.DICT_ITEM_NOT_FOUND });
    await this.items.delete({ id });
    this.codeDict.invalidateCache();
    return { id };
  }
}
