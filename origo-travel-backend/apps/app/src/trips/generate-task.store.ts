import { Injectable, Logger, Optional } from '@nestjs/common';
import { CacheService } from '@travel/redis';

export type GenerateTaskStatus = 'running' | 'done' | 'error';

/** 生成任务快照：客户端断线 / 刷新后据此恢复进度或结果 */
export interface GenerateTaskState {
  taskId: string;
  userId: string;
  status: GenerateTaskStatus;
  stage?: string;
  progress?: number;
  aiAssist?: boolean;
  destination?: { code: string; name: string };
  tripId?: string;
  code?: string;
  message?: string;
  updatedAt: number;
}

/** 对客户端的视图（不暴露 userId） */
export interface GenerateTaskView {
  task_id: string;
  status: GenerateTaskStatus | 'not_found';
  stage?: string;
  progress?: number;
  ai_assist?: boolean;
  destination?: { code: string; name: string };
  trip_id?: string;
  code?: string;
  message?: string;
  updated_at?: number;
}

const TASK_TTL_SECONDS = 3600;
const MEMORY_LIMIT = 500;

/**
 * 生成任务状态存储（Redis 优先，进程内兜底）。
 * 参考 Socket.IO 官方 delivery-guarantees 的 at-least-once 模式：事件只是通知，
 * 真实状态落在带 TTL 的存储里，客户端重连后按 taskId 回查。
 */
@Injectable()
export class GenerateTaskStore {
  private readonly logger = new Logger(GenerateTaskStore.name);
  private readonly memory = new Map<string, { value: GenerateTaskState; expiresAt: number }>();
  private warned = false;

  constructor(@Optional() private readonly cache?: CacheService) {}

  async set(state: GenerateTaskState): Promise<void> {
    this.remember(state);
    if (!this.cache) {
      return;
    }
    try {
      await this.cache.setJson({
        key: this.key(state.taskId),
        value: state,
        ttl: TASK_TTL_SECONDS,
      });
    } catch (err) {
      this.warnOnce(`generate task cache write failed: ${String(err)}`);
    }
  }

  async get(userId: string, taskId: string): Promise<GenerateTaskState | null> {
    let state: GenerateTaskState | null = null;
    if (this.cache) {
      try {
        state = await this.cache.getJson<GenerateTaskState>({ key: this.key(taskId) });
      } catch (err) {
        this.warnOnce(`generate task cache read failed: ${String(err)}`);
      }
    }
    if (!state) {
      state = this.fromMemory(taskId);
    }
    if (!state || state.userId !== userId) {
      return null;
    }
    return state;
  }

  toView(state: GenerateTaskState): GenerateTaskView {
    return {
      task_id: state.taskId,
      status: state.status,
      stage: state.stage,
      progress: state.progress,
      ai_assist: state.aiAssist,
      destination: state.destination,
      trip_id: state.tripId,
      code: state.code,
      message: state.message,
      updated_at: state.updatedAt,
    };
  }

  private key(taskId: string): string {
    return `trips:generate:${taskId}`;
  }

  private remember(state: GenerateTaskState): void {
    const now = Date.now();
    this.memory.set(state.taskId, { value: state, expiresAt: now + TASK_TTL_SECONDS * 1000 });
    if (this.memory.size <= MEMORY_LIMIT) {
      return;
    }
    for (const [id, entry] of this.memory) {
      if (entry.expiresAt <= now) {
        this.memory.delete(id);
      }
    }
    while (this.memory.size > MEMORY_LIMIT) {
      const oldest = this.memory.keys().next().value as string | undefined;
      if (oldest === undefined) {
        break;
      }
      this.memory.delete(oldest);
    }
  }

  private fromMemory(taskId: string): GenerateTaskState | null {
    const entry = this.memory.get(taskId);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.memory.delete(taskId);
      return null;
    }
    return entry.value;
  }

  private warnOnce(message: string): void {
    if (this.warned) {
      return;
    }
    this.warned = true;
    this.logger.warn(message);
  }
}
