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
      this.logs.countBy({ createdAt: today }),
      this.logs.countBy({ createdAt: today, status: GenerationStatus.failed }),
      this.destinations.count(),
    ]);
    return { users, trips, generationsToday, failedToday, destinations };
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
        where: { id: trip.userId },
        select: { id: true, email: true, nickname: true },
      }),
      this.destinations.findOne({ where: { code: trip.destinationCode } }),
      this.logs.find({
        where: { tripId: trip.id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return {
      id: trip.id,
      title: trip.title,
      query: trip.query,
      startDate: trip.startDate,
      destinationCode: trip.destinationCode,
      destinationName: destination?.name || trip.destinationCode,
      wedding: trip.wedding,
      prefs: trip.prefs,
      parsed: trip.parsed,
      days: trip.days,
      hotelPick: trip.hotelPick,
      checklist: trip.checklist,
      risks: trip.risks,
      budget: trip.budget,
      status: trip.status,
      createdAt: trip.createdAt.toISOString(),
      updatedAt: trip.updatedAt.toISOString(),
      user: user
        ? { id: user.id, email: user.email, nickname: user.nickname }
        : { id: trip.userId, email: '', nickname: 'Traveler' },
      generationLogs: logs.map((log) => ({
        id: log.id,
        userId: log.userId,
        tripId: log.tripId,
        query: log.query,
        provider: log.provider,
        model: log.model,
        status: log.status,
        durationMs: log.durationMs,
        errorCode: log.errorCode,
        createdAt: log.createdAt.toISOString(),
      })),
      kb: destination
        ? {
            geoRule: destination.geoRule,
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

  @Get('generationLogs/list')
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
  async listTrips(@Query() { page = 1, pageSize = 20, keyword }: PageQueryDto) {
    let where: FindOptionsWhere<Trip>[] | undefined;
    if (keyword) {
      where = [{ title: ILike(`%${keyword}%`) }, { query: ILike(`%${keyword}%`) }];
    }
    const [rows, total] = await this.trips.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const owners = await this.users.find({
      where: { id: In(rows.map((trip) => trip.userId)) },
      select: { id: true, email: true },
    });
    const emails = new Map(owners.map((user) => [user.id, user.email]));
    const list = rows.map((trip) => ({
      id: trip.id,
      title: trip.title,
      destinationCode: trip.destinationCode,
      days: trip.days.length,
      startDate: trip.startDate,
      wedding: trip.wedding,
      totalCny: trip.budget.totalCny,
      createdAt: trip.createdAt,
      userEmail: emails.get(trip.userId) || '',
    }));
    return { list, pageInfo: { total, page, pageSize } };
  }

  @Get('generationLogs')
  @ApiTags('generationLogs')
  @ApiOperation({ operationId: 'listLogsLegacy', deprecated: true })
  @ApiPageQueries()
  async listLogs(@Query() { page = 1, pageSize = 20, keyword, status }: PageQueryDto) {
    const where: FindOptionsWhere<AiGenerationLog> = {};
    if (keyword) {
      where.query = ILike(`%${keyword}%`);
    }
    if (status) {
      where.status = status as GenerationStatus;
    }
    const [list, total] = await this.logs.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { list, pageInfo: { total, page, pageSize } };
  }
}
