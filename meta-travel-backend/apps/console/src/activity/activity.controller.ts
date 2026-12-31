import { Controller, Get, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { businessDate, businessDayStart, GenerationStatus } from '@travel/core';
import { AiGenerationLog, AppUser, Destination, PageQueryDto, Trip } from '@travel/middleground';
import { FindOptionsWhere, ILike, In, MoreThanOrEqual, Repository } from 'typeorm';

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

  @Get('trips')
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
