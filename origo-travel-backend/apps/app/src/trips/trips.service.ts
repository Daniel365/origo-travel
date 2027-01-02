import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  businessDate,
  CodedError,
  ErrorCode,
  GenerationStatus,
  ItineraryEngine,
  TripDay,
  Prefs,
  HotelPick,
} from '@travel/core';
import {
  AgentClient,
  AgentPlan,
  AiConfigService,
  AiGenerationLog,
  AppGuest,
  AppUser,
  Destination,
  CodeDictionaryService,
  DestinationCacheService,
  resolveEffectivePlan,
  Trip,
  TripVisibility,
} from '@travel/middleground';
import { Repository } from 'typeorm';
import { GenProgress, GenProgressHandler, InternalGenerateResult } from './generate-progress';
import { QuotaService } from './quota.service';
import { GuestService } from '../guest/guest.service';
import { TripSummaryView, TripView, TripViews } from './trip.view';
import { ChecklistDto, GenerateDto, HotelsDto, ItineraryDto, OptimizeDto } from './trips.dto';

const MAX_CHECKLIST_KEYS = 500;
const AI_GENERIC_DESTINATION_CODE = 'ai-generic';

/** 未收录目的地时从 query 提取简短地名，交给 AI provider 自由规划 */
function inferDestinationName(query: string): string {
  const cleaned = query
    .replace(/\d+\s*天/g, '')
    .replace(/旅行|旅游|行程|之旅|攻略|游玩|自由行/g, '')
    .replace(/[\s，,。.!！?？]+/g, ' ')
    .trim();
  return (cleaned || query.trim()).slice(0, 24);
}

interface OwnedTrip {
  userId?: string | null;
  guestId?: string | null;
  id: string;
}

interface EditableTrip {
  trip: Trip;
  destination: Destination;
}

@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);

  constructor(
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    @InjectRepository(Destination) private readonly destinations: Repository<Destination>,
    @InjectRepository(AiGenerationLog) private readonly logs: Repository<AiGenerationLog>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly destinationCache: DestinationCacheService,
    private readonly agent: AgentClient,
    private readonly engine: ItineraryEngine,
    private readonly quota: QuotaService,
    private readonly aiConfig: AiConfigService,
    private readonly guests: GuestService,
    private readonly codeDict: CodeDictionaryService,
  ) {}

  async generate({
    userId,
    guest,
    ip,
    deviceHash,
    dto,
    taskId,
    onProgress,
  }: {
    userId?: string | null;
    guest?: AppGuest | null;
    ip?: string;
    deviceHash?: string | null;
    dto: GenerateDto;
    taskId?: string;
    onProgress?: GenProgressHandler;
  }): Promise<InternalGenerateResult> {
    const startDate = dto.start_date || businessDate({ offsetDays: 30 });
    if (startDate < businessDate()) {
      throw this.invalid({ field: 'startDate', rule: 'minDate' });
    }
    this.emitProgress(onProgress, taskId, { stage: 'parsing', progress: 8 });
    // Resolve the destination before charging the quota.
    const destination = await this.matchDestination({ query: dto.query });
    let quotaKey: string;
    if (guest) {
      quotaKey = await this.guests.consumeTrial({ guest, ip: ip || '' });
    } else {
      const user = await this.users.findOneByOrFail({ id: userId as string });
      if (user.risk_flag === 'restricted') {
        throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
      }
      const effectivePlan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until });
      quotaKey = await this.quota.consume({
        userId: user.id,
        plan: effectivePlan,
        planCode: user.plan_code,
        ip,
        deviceHash,
      });
    }
    const regionGroups = await this.codeDict.deriveRegionGroups(destination.code);
    // 文档 §5：配额检查在 parsing 之后、kb_match 之前；未收录目的地统一落到 ai-generic，即 AI 辅助生成
    const aiAssist = destination.code === AI_GENERIC_DESTINATION_CODE;
    this.emitProgress(onProgress, taskId, {
      stage: 'kb_match',
      progress: 22,
      aiAssist,
      destination: { code: destination.code, name: destination.name },
    });
    if (aiAssist) {
      this.emitProgress(onProgress, taskId, {
        stage: 'ai_generating',
        progress: 45,
        aiAssist: true,
      });
    } else {
      this.emitProgress(onProgress, taskId, { stage: 'assembling', progress: 50, aiAssist: false });
    }
    const startedAt = Date.now();
    try {
      const plan = await this.requestPlan({ query: dto.query, startDate, dto, destination, regionGroups });
      // requestPlan 返回即 Agent 响应已通过校验
      this.emitProgress(onProgress, taskId, { stage: 'validating', progress: 80 });
      this.emitProgress(onProgress, taskId, { stage: 'saving', progress: 92 });
      const trip = await this.trips.save(
        this.buildTrip({
          userId: guest ? null : (userId as string),
          guestId: guest ? guest.id : null,
          dto,
          startDate,
          destination,
          plan,
          regionGroups,
        }),
      );
      await this.log({
        userId: guest ? null : (userId as string),
        query: dto.query,
        startedAt,
        plan,
        tripId: trip.id,
        destinationCode: destination.code,
      });
      const view = TripViews.detail({
        trip,
        destination,
        engine: this.engine,
        viewerId: guest ? undefined : userId || undefined,
      });
      this.emitProgress(onProgress, taskId, { stage: 'done', progress: 100, aiAssist });
      return { trip: view, aiAssist };
    } catch (err) {
      if (guest) {
        await this.guests.refundTrialKey({ key: quotaKey });
      } else {
        await this.quota.refund({ key: quotaKey });
      }
      await this.log({ userId: guest ? null : (userId as string), query: dto.query, startedAt, destinationCode: destination.code, error: err });
      throw err;
    }
  }

  /** 进度回调是旁路：未传回调零开销，回调自身抛错不影响生成主流程 */
  private emitProgress(
    onProgress: GenProgressHandler | undefined,
    taskId: string | undefined,
    event: Omit<GenProgress, 'taskId'>,
  ): void {
    if (!onProgress) {
      return;
    }
    try {
      if (taskId) {
        onProgress({ taskId, ...event });
        return;
      }
      onProgress({ ...event });
    } catch (err) {
      this.logger.warn(`progress callback failed: ${String(err)}`);
    }
  }

  async list({
    userId,
    guestId,
    page = 1,
    pageSize = 20,
  }: {
    userId?: string | null;
    guestId?: string | null;
    page?: number;
    pageSize?: number;
  }): Promise<{
    list: TripSummaryView[];
    page_info: { total: number; page: number; page_size: number };
  }> {
    if (!userId && !guestId) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const [rows, total] = await this.trips.findAndCount({
      where: guestId && !userId ? { guest_id: guestId } : { user_id: userId as string },
      order: { created_at: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      list: rows.map((trip) => TripViews.summary({ trip })),
      page_info: { total, page, page_size: pageSize },
    };
  }

  /** 本人可看任意自己的行程；非本人只能看 visibility=public 的公开行程（只读） */
  async detail({ userId, guestId, id }: OwnedTrip): Promise<TripView> {
    const trip = await this.trips.findOneBy({ id });
    if (!trip) throw new CodedError({ code: ErrorCode.TRIP_NOT_FOUND });
    const isOwner =
      (userId != null && trip.user_id === userId) || (guestId != null && trip.guest_id === guestId);
    if (!isOwner && String(trip.visibility) !== 'public') {
      // 与不存在同码，避免枚举他人私有行程
      throw new CodedError({ code: ErrorCode.TRIP_NOT_FOUND });
    }
    const destination = await this.destinations.findOneBy({ code: trip.destination_code });
    return TripViews.detail({
      trip,
      destination,
      engine: this.engine,
      viewerId: isOwner && trip.user_id ? trip.user_id : undefined,
    });
  }

  /** 本人切换行程公开状态，返回最新详情 */
  async updateVisibility({
    userId,
    id,
    visibility,
  }: OwnedTrip & { visibility: 'private' | 'public' }): Promise<TripView> {
    const trip = await this.owned({ userId, id });
    if (String(trip.visibility) !== visibility) {
      await this.trips.update(
        { id: trip.id, user_id: userId },
        { visibility: visibility as TripVisibility },
      );
      trip.visibility = visibility as TripVisibility;
    }
    const destination = await this.destinations.findOneBy({ code: trip.destination_code });
    return TripViews.detail({ trip, destination, engine: this.engine, viewerId: userId });
  }

  async remove({ userId, guestId, id }: OwnedTrip): Promise<{ id: string }> {
    const where = guestId && !userId ? { id, guestId } : { id, userId: userId as string };
    const result = await this.trips.delete(where);
    if (!result.affected) {
      throw new CodedError({ code: ErrorCode.TRIP_NOT_FOUND });
    }
    return { id };
  }

  /** Reorder, move across days, or delete items (ids left out are removed). */
  async updateItinerary({ userId, id, dto }: OwnedTrip & { dto: ItineraryDto }) {
    const editable = await this.editable({ userId, id });
    const days = this.engine.applyOrdering({ days: editable.trip.days, ordering: dto.days });
    return this.recompute({ ...editable, days });
  }

  async updateHotels({ userId, id, dto }: OwnedTrip & { dto: HotelsDto }) {
    const editable = await this.editable({ userId, id });
    Object.entries(dto.pick).forEach(([city, index]) => {
      const group = editable.destination.hotels.find((g) => g.city === city);
      if (!group || !Number.isInteger(index) || !group.list[index]) {
        throw this.invalid({ field: `pick.${city}`, rule: 'isIn' });
      }
    });
    return this.recompute({ ...editable, hotelPick: { ...editable.trip.hotel_pick, ...dto.pick } });
  }

  async optimize({ userId, id, dto }: OwnedTrip & { dto: OptimizeDto }) {
    const editable = await this.editable({ userId, id });
    const { trip, destination } = editable;
    const result = this.engine.optimize({
      action: dto.action,
      days: trip.days,
      prefs: trip.prefs,
      hotels: destination.hotels,
      hotelPick: trip.hotel_pick,
    });
    return this.recompute({ ...editable, ...result });
  }

  async updateChecklist({ userId, id, dto }: OwnedTrip & { dto: ChecklistDto }) {
    const trip = await this.owned({ userId, id });
    if (!(dto.key in trip.checklist) && Object.keys(trip.checklist).length >= MAX_CHECKLIST_KEYS) {
      throw this.invalid({ field: 'key', rule: 'maxKeys' });
    }
    // Single-statement jsonb merge so quick successive ticks cannot overwrite each other.
    await this.trips
      .createQueryBuilder()
      .update(Trip)
      .set({ checklist: () => 'checklist || jsonb_build_object(:key::text, :checked::boolean)' })
      .where('id = :id', { id: trip.id })
      .setParameters({ key: dto.key, checked: dto.checked })
      .execute();
    return this.detail({ userId, id });
  }

  private async recompute({
    trip,
    destination,
    days = trip.days,
    prefs = trip.prefs,
    hotelPick = trip.hotel_pick,
  }: EditableTrip & { days?: TripDay[]; prefs?: Prefs; hotelPick?: HotelPick }) {
    const budget = this.engine.computeBudget({ days, prefs, kb: { budgetBase: destination.budget_base, hotels: destination.hotels }, hotelPick });
    const regionGroups = await this.codeDict.deriveRegionGroups(destination.code);
    const risks = this.engine.computeRisks({
      parsed: trip.parsed,
      startDate: trip.start_date,
      days,
      kb: { regionGroups, rainyMonths: destination.rainy_months },
    });
    // Only the recomputed columns, so a concurrent checklist tick is not clobbered.
    await this.trips.update({ id: trip.id }, { days, prefs, hotel_pick: hotelPick, budget, risks });
    return this.detail({ userId: trip.user_id, id: trip.id });
  }

  private async owned({ userId, guestId, id }: OwnedTrip): Promise<Trip> {
    const where = guestId && !userId ? { id, guestId } : { id, userId: userId as string };
    const trip = await this.trips.findOneBy(where);
    if (!trip) {
      throw new CodedError({ code: ErrorCode.TRIP_NOT_FOUND });
    }
    return trip;
  }

  private async editable({ userId, id }: OwnedTrip): Promise<EditableTrip> {
    const trip = await this.owned({ userId, id });
    const destination = await this.destinations.findOneBy({ code: trip.destination_code });
    if (!destination) {
      throw new CodedError({ code: ErrorCode.DESTINATION_NOT_FOUND });
    }
    return { trip, destination };
  }

  private async matchDestination({ query }: { query: string }): Promise<Destination> {
    const match = await this.destinationCache.matchQuery({ query });
    const destination =
      match && (await this.destinations.findOneBy({ code: match.code, enabled: true }));
    if (!destination) {
      // 未收录目的地一律走 AI 生成，不再因本地知识库未覆盖而拒绝
      return {
        code: AI_GENERIC_DESTINATION_CODE,
        name: inferDestinationName(query),
        keywords: [],
        iso2: '',
        continent_code: '',
        subregion_code: '',
        geo_rule: '',
        rainy_months: [],
        budget_base: { flightCny: 0, spareCny: 0 },
        visa: [],
        landing: [],
        tips: [],
        hotels: [],
        packing: [],
        countdown: [],
        enabled: true,
      } as Destination;
    }
    return destination;
  }

  private async requestPlan({
    query,
    startDate,
    dto,
    destination,
    regionGroups,
  }: {
    query: string;
    startDate: string;
    dto: GenerateDto;
    destination: Destination;
    regionGroups?: { code: string; cities: string[] }[];
  }): Promise<AgentPlan> {
    const { code, name, keywords, geo_rule, rainy_months } = destination;
    const derivedGroups = regionGroups ?? (await this.codeDict.deriveRegionGroups(destination.code));
    const aiConfig = await this.aiConfig.resolveForRequest();
    return this.agent.generate({
      request: {
        query,
        startDate,
        prefs: dto.prefs,
        destination: { code, name, keywords, regionGroups: derivedGroups, geoRule: geo_rule, rainyMonths: rainy_months },
        ...(aiConfig ? { aiConfig } : {}),
      },
    });
  }

  private buildTrip({
    userId,
    guestId = null,
    dto,
    startDate,
    destination,
    plan,
    regionGroups,
  }: {
    userId: string | null;
    guestId?: string | null;
    dto: GenerateDto;
    startDate: string;
    destination: Destination;
    plan: AgentPlan;
    regionGroups: { code: string; cities: string[] }[];
  }): Trip {
    const { days, parsed } = plan;
    const prefs = { ...dto.prefs };
    const hotelPick = this.engine.defaultHotelPick({
      hotels: destination.hotels,
      level: prefs.level,
    });
    return this.trips.create({
      user_id: userId,
      guest_id: guestId,
      destination_code: destination.code,
      title: plan.title.slice(0, 255),
      query: dto.query,
      start_date: startDate,
      wedding: parsed.wedding,
      prefs,
      parsed,
      days,
      hotel_pick: hotelPick,
      checklist: {},
      budget: this.engine.computeBudget({ days, prefs, kb: { budgetBase: destination.budget_base, hotels: destination.hotels }, hotelPick }),
      risks: this.engine.computeRisks({ parsed, startDate, days, kb: { regionGroups, rainyMonths: destination.rainy_months } }),
    });
  }

  private async log({
    userId,
    query,
    startedAt,
    plan,
    tripId = null,
    destinationCode = '',
    error,
  }: {
    userId: string | null;
    query: string;
    startedAt: number;
    plan?: AgentPlan;
    tripId?: string | null;
    destinationCode?: string;
    error?: unknown;
  }): Promise<void> {
    let status = GenerationStatus.success;
    let errorCode: string | null = null;
    if (error) {
      status = GenerationStatus.failed;
      errorCode = ErrorCode.COMMON_INTERNAL_ERROR;
      if (error instanceof CodedError) {
        errorCode = error.code;
      }
    }
    try {
      await this.logs.insert({
        user_id: userId,
        trip_id: tripId,
        destination_code: destinationCode || '',
        query: query.slice(0, 255),
        provider: plan?.provider || '',
        model: plan?.model || '',
        status,
        error_code: errorCode,
        duration_ms: Date.now() - startedAt,
      });
    } catch (err) {
      this.logger.error(`failed to write generation log: ${String(err)}`);
    }
  }

  private invalid({ field, rule }: { field: string; rule: string }): CodedError {
    return new CodedError({
      code: ErrorCode.COMMON_VALIDATION_FAILED,
      data: { errors: [{ field, rule }] },
    });
  }
}
