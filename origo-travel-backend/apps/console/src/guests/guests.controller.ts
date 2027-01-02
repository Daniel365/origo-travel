import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConsoleRole, CodedError, ErrorCode } from '@travel/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AppGuest, AppGuestStatus, ApiPageQueries } from '@travel/middleground';
import { Repository } from 'typeorm';
import { Roles } from '../auth/activeAdmin.guard';
import {
  GuestAdminItemResponseDto,
  GuestAdminPageResponseDto,
  GuestListQueryDto,
  GuestStatusUpdateDto,
} from './guests.dto';

@ApiTags('guests')
@Controller('guests')
export class GuestsAdminController {
  constructor(@InjectRepository(AppGuest) private readonly guests: Repository<AppGuest>) {}

  @Get('list')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: GuestAdminPageResponseDto })
  @ApiPageQueries()
  async list(@Query() query: GuestListQueryDto) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(200, Math.max(1, query.page_size || 20));
    const qb = this.guests
      .createQueryBuilder('g')
      .orderBy('g.last_active_at', 'DESC');
    if (query.status) qb.andWhere('g.status = :status', { status: query.status });
    if (query.keyword?.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      qb.andWhere('(g.nickname ILIKE :kw OR g.device_id_hash ILIKE :kw OR g.id::text = :exactId)', {
        kw,
        exactId: query.keyword.trim(),
      });
    }
    const [rows, total] = await qb.skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const fpHashes = Array.from(new Set(rows.map((g) => g.fingerprint_hash).filter((v): v is string => Boolean(v))));
    const counts = new Map<string, number>();
    if (fpHashes.length) {
      const raw = await this.guests
        .createQueryBuilder('g2')
        .select('g2.fingerprint_hash', 'fp')
        .addSelect('COUNT(*)', 'cnt')
        .where('g2.fingerprint_hash IN (:...fps)', { fps: fpHashes })
        .groupBy('g2.fingerprint_hash')
        .getRawMany<{ fp: string; cnt: string }>();
      for (const r of raw) counts.set(r.fp, Number(r.cnt));
    }
    return {
      list: rows.map((g) => this.toView(g, g.fingerprint_hash ? counts.get(g.fingerprint_hash) || 1 : 1)),
      page_info: { total, page, page_size: pageSize },
    };
  }

  @Patch('update-status/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'updateStatus' })
  @ApiOkResponse({ type: GuestAdminItemResponseDto })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuestStatusUpdateDto,
  ) {
    if (dto.status !== AppGuestStatus.active && dto.status !== AppGuestStatus.disabled) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const guest = await this.guests.findOneBy({ id });
    if (!guest) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    if (guest.status === AppGuestStatus.converted) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    guest.status = dto.status;
    const saved = await this.guests.save(guest);
    return this.toView(saved, 1);
  }

  private toView(g: AppGuest, sameFingerprintCount = 1): GuestAdminItemResponseDto {
    return {
      id: g.id,
      nickname: g.nickname,
      status: g.status,
      role_code: g.role_code,
      language: g.language,
      source: g.source,
      last_ip: g.last_ip,
      user_agent: g.user_agent,
      trial_used_count: g.trial_used_count,
      device_id_hash: g.device_id_hash,
      fingerprint_hash: g.fingerprint_hash || null,
      same_fingerprint_count: sameFingerprintCount,
      first_ip: g.first_ip || null,
      bound_user_id: g.bound_user_id,
      bound_at: g.bound_at ? g.bound_at.toISOString() : null,
      last_active_at: g.last_active_at.toISOString(),
      expires_at: g.expires_at.toISOString(),
      created_at: g.created_at.toISOString(),
    };
  }
}
