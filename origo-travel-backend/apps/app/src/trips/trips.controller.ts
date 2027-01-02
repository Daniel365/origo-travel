import { Headers,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Ip,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { GuestService } from '../guest/guest.service';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CodedError, ErrorCode } from '@travel/core';
import type { ErrorCodeValue } from '@travel/core';
import {
  RequirePermission,
  AllowGuest,
  ApiPageQueries,
  AppGuest,
  AuthPrincipal,
  CurrentGuest,
  CurrentUser,
  PageQueryDto,
} from '@travel/middleground';
import { randomUUID } from 'node:crypto';
import type { FastifyReply } from 'fastify';
import { RealtimeService } from '../realtime/realtime.service';
import { GenerateTaskState, GenerateTaskStore, GenerateTaskView } from './generate-task.store';
import {
  ChecklistDto,
  GenerateDto,
  GenerateStreamDto,
  HotelsDto,
  ItineraryDto,
  OptimizeDto,
  UpdateVisibilityDto,
} from './trips.dto';
import { TripsService } from './trips.service';
import {
  TripDeletedResponseDto,
  TripListResponseDto,
  TripViewResponseDto,
  GenerateTaskViewResponseDto,
} from './trips.response.dto';

const SSE_HEARTBEAT_MS = 15_000;

@ApiTags('trips')
@Controller('trips')
export class TripsController {
  constructor(
    private readonly trips: TripsService,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly tasks?: GenerateTaskStore,
  ) {}

  /** 规范五动作：list / details / delete；generate / optimize / update* 为具名领域动作。 */
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: TripListResponseDto })
  @ApiPageQueries()
  @AllowGuest()
  listCanonical(@CurrentUser() user: AuthPrincipal, @Query() query: PageQueryDto) {
    const guestId = user.principalType === 'guest' ? user.guestId : null;
    const userId = user.principalType === 'guest' ? null : user.id;
    return this.trips.list({ userId, guestId, page: query.page, pageSize: query.page_size });
  }

  @Get('details/:id')
  @AllowGuest()
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: TripViewResponseDto })
  detailCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    const guestId = user.principalType === 'guest' ? user.guestId : null;
    const userId = user.principalType === 'guest' ? null : user.id;
    return this.trips.detail({ userId, guestId, id });
  }

  @Delete('delete/:id')
  @AllowGuest()
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: TripDeletedResponseDto })
  removeCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    const guestId = user.principalType === 'guest' ? user.guestId : null;
    const userId = user.principalType === 'guest' ? null : user.id;
    return this.trips.remove({ userId, guestId, id });
  }

  @Post('generate')
  @AllowGuest()
  @RequirePermission('trip:generate')
  @HttpCode(200)
  @ApiOperation({ operationId: 'generate' })
  @ApiOkResponse({ type: TripViewResponseDto })
  async generate(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: GenerateDto,
    @CurrentGuest() guest?: AppGuest | null,
    @Ip() ip?: string,
    @Headers('x-device-id') headerDeviceId?: string,
    @Headers('x-device-fingerprint') fpHeader?: string,
  ) {
    const rawDev = (fpHeader || headerDeviceId || '').trim();
    const { trip } = await this.trips.generate({
      userId: user.principalType === 'guest' ? null : user.id,
      guest: guest || null,
      ip,
      deviceHash: rawDev ? GuestService.hashClientId(rawDev) : null,
      dto,
    });
    return trip;
  }

  /**
   * SSE 进度流：手动 hijack Fastify reply 后直接写 raw，事件为 progress / result / error。
   * DTO 与鉴权仍走全局管道与守卫（失败在流建立前返回 400/401 JSON）。
   */
  @Post('generate/stream')
  @AllowGuest()
  @RequirePermission('trip:generate')
  @HttpCode(200)
  @ApiOperation({ operationId: 'generateStream' })
  async generateStream(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: GenerateStreamDto,
    @Res() reply: FastifyReply,
    @CurrentGuest() guest?: AppGuest | null,
    @Ip() ip?: string,
    @Headers('x-device-id') headerDeviceId?: string,
    @Headers('x-device-fingerprint') fpHeader?: string,
  ): Promise<void> {
    const ownerKey = user.principalType === 'guest' ? `guest:${user.guestId || guest?.id}` : user.id;
    const taskId = dto.task_id || randomUUID();
    let snapshot: GenerateTaskState = {
      taskId,
      userId: ownerKey,
      status: 'running',
      progress: 0,
      updatedAt: Date.now(),
    };
    // 串行落库，避免并发 set 乱序覆盖较新的阶段
    let persistence: Promise<void> = Promise.resolve();
    const persist = (patch: Partial<GenerateTaskState>) => {
      snapshot = { ...snapshot, ...patch, updatedAt: Date.now() };
      const current = snapshot;
      persistence = persistence.then(async (): Promise<void> => {
        if (!this.tasks) {
          return;
        }
        try {
          await this.tasks.set(current);
        } catch {
          // 状态存储是旁路，失败不影响生成主链路
        }
      });
    };
    persist({});
    const raw = reply.raw;
    reply.hijack();
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.flushHeaders?.();
    // 客户端中途断开时写入会触发 stream error，这里吞掉，避免未处理错误影响进程
    raw.on('error', () => undefined);

    const canWrite = () => !raw.writableEnded && !raw.destroyed;
    const writeEvent = (event: string, data: unknown) => {
      if (!canWrite()) {
        return;
      }
      try {
        raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch {
        // 写流失败（连接已断）：停止写 SSE，但生成继续完成并落库
      }
    };
    const emitRealtime = (event: string, payload: unknown) => {
      if (!this.realtime) {
        return;
      }
      try {
        this.realtime.emitToUser(ownerKey, event, payload);
      } catch {
        // 实时推送是旁路，不影响 SSE 主链路
      }
    };
    const heartbeat = setInterval(() => {
      if (!canWrite()) {
        return;
      }
      try {
        raw.write(': ping\n\n');
      } catch {
        // ignore heartbeat write failures on closed sockets
      }
    }, SSE_HEARTBEAT_MS);
    heartbeat.unref?.();

    try {
      const rawDev = (fpHeader || headerDeviceId || '').trim();
      const { trip, aiAssist } = await this.trips.generate({
        userId: user.principalType === 'guest' ? null : user.id,
        guest: guest || null,
        ip,
        deviceHash: rawDev ? GuestService.hashClientId(rawDev) : null,
        dto,
        taskId,
        onProgress: (event) => {
          // 契约 §3：done(100) 由 result 事件承载，不单独发 progress
          if (event.stage === 'done') {
            return;
          }
          persist({
            status: 'running',
            stage: event.stage,
            progress: event.progress,
            aiAssist: event.aiAssist,
            destination: event.destination,
          });
          const progressPayload = {
            stage: event.stage,
            progress: event.progress,
            ai_assist: event.aiAssist,
            destination: event.destination,
          };
          writeEvent('progress', progressPayload);
          emitRealtime('ai:generate:progress', progressPayload);
        },
      });
      persist({
        status: 'done',
        stage: 'done',
        progress: 100,
        aiAssist,
        tripId: trip.id,
      });
      await persistence;
      writeEvent('result', { task_id: taskId, trip, ai_assist: aiAssist });
      emitRealtime('ai:generate:done', { task_id: taskId, trip_id: trip.id, ai_assist: aiAssist });
    } catch (err) {
      let code: ErrorCodeValue = ErrorCode.COMMON_INTERNAL_ERROR;
      if (err instanceof CodedError) {
        code = err.code;
      }
      let message = String(err);
      if (err instanceof Error) {
        message = err.message;
      }
      persist({ status: 'error', code, message });
      await persistence;
      writeEvent('error', { task_id: taskId, code, message });
      emitRealtime('ai:generate:error', { task_id: taskId, code, message });
    } finally {
      clearInterval(heartbeat);
      if (!raw.writableEnded) {
        try {
          raw.end();
        } catch {
          // 客户端已断开
        }
      }
    }
  }

  /** 生成任务状态回查：SSE 断线或页面重进时按 taskId 恢复进度 / 结果（仅任务发起人可读） */
  @Get('generate/status/:task_id')
  @AllowGuest()
  @ApiOperation({ operationId: 'generateStatus' })
  @ApiOkResponse({ type: GenerateTaskViewResponseDto })
  async generateStatus(
    @CurrentUser() user: AuthPrincipal,
    @Param('task_id') taskId: string,
  ): Promise<GenerateTaskView> {
    const ownerKey = user.principalType === 'guest' ? `guest:${user.guestId}` : user.id;
    const state = await this.tasks?.get(ownerKey, taskId);
    if (!state) {
      return { task_id: taskId, status: 'not_found' };
    }
    if (!this.tasks) {
      return { task_id: taskId, status: 'not_found' };
    }
    return this.tasks.toView(state);
  }

  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  @ApiPageQueries()
  list(@CurrentUser() user: AuthPrincipal, @Query() query: PageQueryDto) {
    return this.trips.list({ userId: user.id, page: query.page, pageSize: query.page_size });
  }

  @Get(':id')
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  detail(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.detail({ userId: user.id, id });
  }

  @Delete(':id')
  @ApiOperation({ operationId: 'deleteLegacy', deprecated: true })
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.remove({ userId: user.id, id });
  }

  @Put(':id/itinerary')
  @ApiOperation({ operationId: 'updateItinerary' })
  @ApiOkResponse({ type: TripViewResponseDto })
  updateItinerary(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ItineraryDto,
  ) {
    return this.trips.updateItinerary({ userId: user.id, id, dto });
  }

  @Put(':id/hotels')
  @ApiOperation({ operationId: 'updateHotels' })
  @ApiOkResponse({ type: TripViewResponseDto })
  updateHotels(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HotelsDto,
  ) {
    return this.trips.updateHotels({ userId: user.id, id, dto });
  }

  @Put(':id/visibility')
  @ApiOperation({ operationId: 'updateVisibility' })
  @ApiOkResponse({ type: TripViewResponseDto })
  updateVisibility(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVisibilityDto,
  ) {
    return this.trips.updateVisibility({ userId: user.id, id, visibility: dto.visibility });
  }

  @Put(':id/checklist')
  @ApiOperation({ operationId: 'updateChecklist' })
  @ApiOkResponse({ type: TripViewResponseDto })
  updateChecklist(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChecklistDto,
  ) {
    return this.trips.updateChecklist({ userId: user.id, id, dto });
  }

  @Post(':id/optimize')
  @HttpCode(200)
  @ApiOperation({ operationId: 'optimize' })
  @ApiOkResponse({ type: TripViewResponseDto })
  optimize(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OptimizeDto,
  ) {
    return this.trips.optimize({ userId: user.id, id, dto });
  }
}
