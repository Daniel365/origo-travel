import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import {
  businessDate,
  businessDayStart,
  CodedError,
  ErrorCode,
  GenerationStatus,
} from '@travel/core';
import {
  AiGenerationLog,
  ApiPageQueries,
  AppUser,
  Destination,
  PageQueryDto,
  Trip,
} from '@travel/middleground';
import { FindOptionsWhere, ILike, In, MoreThanOrEqual, Repository } from 'typeorm';
import {
  ConsoleGenerationLogListResponseDto,
  ConsoleTripListResponseDto,
  ConsoleTripReportResponseDto,
  DashboardStatsResponseDto,
} from './activity.response.dto';

/** Read-only operational views: dashboard counters, user trips and AI generation logs. */
@Controller()
export class ActivityController {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    @InjectRepository(Destination) private readonly destinations: Repository<Destination>,
    @InjectRepository(AiGenerationLog) private readonly logs: Repository<AiGenerationLog>,
  ) {}

  @Get('dashboard/stats')
  @ApiTags('dashboard')
  @ApiOperation({ operationId: 'stats' })
  @ApiOkResponse({ type: DashboardStatsResponseDto })
  async stats() {
    const today = MoreThanOrEqual(businessDayStart({ date: businessDate() }));
    const [users, trips, generationsToday, failedToday, destinations] = await Promise.all([
      this.users.count(),
      this.trips.count(),
      this.logs.countBy({ created_at: today }),
      this.logs.countBy({ created_at: today, status: GenerationStatus.failed }),
      this.destinations.count(),
    ]);
    return { users, trips, generations_today: generationsToday, failed_today: failedToday, destinations };
  }

  @Get('trips/list')
  @ApiTags('trips')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: ConsoleTripListResponseDto })
  @ApiPageQueries()
  listTripsCanonical(@Query() query: PageQueryDto) {
    return this.listTrips(query);
  }

  /** 规范五动作：完整行程报告（含日程、酒店、清单、预算、知识库与 AI 生成日志）。 */
  @Get('trips/details/:id')
  @ApiTags('trips')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsoleTripReportResponseDto })
  async tripDetails(@Param('id', ParseUUIDPipe) id: string) {
    const trip = await this.trips.findOne({ where: { id } });
    if (!trip) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    const [user, destination, logs] = await Promise.all([
      this.users.findOne({
        where: { id: trip.user_id },
        select: { id: true, email: true, nickname: true },
      }),
      this.destinations.findOne({ where: { code: trip.destination_code } }),
      this.logs.find({
        where: { trip_id: trip.id },
        order: { created_at: 'DESC' },
      }),
    ]);
    return {
      id: trip.id,
      title: trip.title,
      query: trip.query,
      start_date: trip.start_date,
      destination_code: trip.destination_code,
      destination_name: destination?.name || trip.destination_code,
      wedding: trip.wedding,
      prefs: trip.prefs,
      parsed: trip.parsed,
      days: trip.days,
      hotel_pick: trip.hotel_pick,
      checklist: trip.checklist,
      risks: trip.risks,
      budget: trip.budget,
      status: trip.status,
      created_at: trip.created_at.toISOString(),
      updated_at: trip.updated_at.toISOString(),
      user: user
        ? { id: user.id, email: user.email, nickname: user.nickname }
        : { id: trip.user_id, email: '', nickname: 'Traveler' },
      generation_logs: logs.map((log) => ({
        id: log.id,
        user_id: log.user_id,
        trip_id: log.trip_id,
        query: log.query,
        provider: log.provider,
        model: log.model,
        status: log.status,
        duration_ms: log.duration_ms,
        error_code: log.error_code,
        created_at: log.created_at.toISOString(),
      })),
      kb: destination
        ? {
            geo_rule: destination.geo_rule,
            visa: destination.visa,
            landing: destination.landing,
            tips: destination.tips,
            hotels: destination.hotels,
            packing: destination.packing,
            countdown: destination.countdown,
          }
        : null,
    };
  }

  @Get('generation-logs/list')
  @ApiTags('generationLogs')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: ConsoleGenerationLogListResponseDto })
  @ApiPageQueries()
  listLogsCanonical(@Query() query: PageQueryDto) {
    return this.listLogs(query);
  }

  @Get('trips')
  @ApiTags('trips')
  @ApiOperation({ operationId: 'listTripsLegacy', deprecated: true })
  @ApiPageQueries()
  async listTrips(@Query() { page = 1, page_size = 20, keyword }: PageQueryDto) {
    let where: FindOptionsWhere<Trip>[] | undefined;
    if (keyword) {
      where = [{ title: ILike(`%${keyword}%`) }, { query: ILike(`%${keyword}%`) }];
    }
    const [rows, total] = await this.trips.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * page_size,
      take: page_size,
    });
    const owners = await this.users.find({
      where: { id: In(rows.map((trip) => trip.user_id)) },
      select: { id: true, email: true },
    });
    const emails = new Map(owners.map((user) => [user.id, user.email]));
    const list = rows.map((trip) => ({
      id: trip.id,
      title: trip.title,
      destination_code: trip.destination_code,
      days: trip.days.length,
      start_date: trip.start_date,
      wedding: trip.wedding,
      total_cny: Number((trip.budget as any)?.total_cny ?? (trip.budget as any)?.totalCny ?? 0),
      created_at: trip.created_at instanceof Date ? trip.created_at.toISOString() : trip.created_at,
      user_email: emails.get(trip.user_id) || '',
    }));
    return { list, page_info: { total, page, page_size } };
  }

  @Get('generationLogs')
  @ApiTags('generationLogs')
  @ApiOperation({ operationId: 'listLogsLegacy', deprecated: true })
  @ApiPageQueries()
  async listLogs(@Query() { page = 1, page_size = 20, keyword, status }: PageQueryDto) {
    const where: FindOptionsWhere<AiGenerationLog> = {};
    if (keyword) {
      where.query = ILike(`%${keyword}%`);
    }
    if (status) {
      where.status = status as GenerationStatus;
    }
    const [list, total] = await this.logs.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * page_size,
      take: page_size,
    });
    return { list, page_info: { total, page, page_size } };
  }
}
