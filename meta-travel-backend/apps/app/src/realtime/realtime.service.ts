import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { TokenAudience, TokenService } from '@travel/middleground';
import { RedisEnv } from '@travel/redis';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server as HttpServer } from 'node:http';
import Redis from 'ioredis';
import { Server, Socket } from 'socket.io';

export const REALTIME_PUSH = 'REALTIME_PUSH';

/**
 * Socket.IO 实时通道（通知与 AI 生成任务事件共用）。
 * 生命周期内把 Server 挂到 Fastify 的底层 http server；未就绪时 emitToUser 静默 no-op。
 */
@Injectable()
export class RealtimeService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly tokens = new TokenService(TokenAudience.user);
  private io: Server | null = null;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private notReadyWarned = false;

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.io) {
      return;
    }
    const server = this.adapterHost.httpAdapter?.getHttpServer?.() as HttpServer | undefined;
    if (!server) {
      this.logger.warn('Socket.IO not attached: http server is unavailable');
      return;
    }
    const io = new Server(server, {
      path: '/socket.io',
      // 仅 WebSocket：客户端本身就是原生 WS，禁掉 long-polling 后多实例无需 sticky session
      transports: ['websocket'],
      serveClient: false,
      cors: this.corsOptions(),
    });
    io.use((socket, next) => {
      const token = this.extractToken(socket);
      if (!token) {
        next(new Error('unauthorized'));
        return;
      }
      try {
        const principal = this.tokens.verify({ token });
        if (!principal || !principal.id) {
          next(new Error('unauthorized'));
          return;
        }
        (socket.data as { uid?: string }).uid = principal.id;
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });
    io.on('connection', (socket) => {
      const data = socket.data as { uid?: unknown };
      let uid = '';
      if (typeof data.uid === 'string') {
        uid = data.uid;
      }
      if (!uid) {
        socket.disconnect(true);
        return;
      }
      void socket.join(`user:${uid}`);
      socket.emit('connection:established', { uid, timestamp: Date.now() });
    });
    this.io = io;
    await this.attachRedisAdapter(io);
    this.logger.log('Socket.IO realtime channel ready at /socket.io');
  }

  onModuleDestroy(): void {
    const io = this.io;
    this.io = null;
    if (io) {
      try {
        io.disconnectSockets(true);
        void io.close();
      } catch (err) {
        this.logger.warn(`Socket.IO close failed: ${String(err)}`);
      }
    }
    for (const client of [this.pubClient, this.subClient]) {
      if (client) {
        try {
          client.disconnect();
        } catch {
          // ignore shutdown cleanup errors
        }
      }
    }
    this.pubClient = null;
    this.subClient = null;
  }

  /** 向指定用户的房间推送事件；服务未就绪时 no-op 并只告警一次 */
  emitToUser(userId: string, event: string, payload: unknown): void {
    if (!userId) {
      return;
    }
    if (!this.io) {
      if (!this.notReadyWarned) {
        this.notReadyWarned = true;
        this.logger.warn(
          'RealtimeService is not ready; emitToUser calls are ignored until startup completes',
        );
      }
      return;
    }
    try {
      this.io.to(`user:${userId}`).emit(event, payload);
    } catch (err) {
      this.logger.warn(`emitToUser(${event}) failed: ${String(err)}`);
    }
  }

  isReady(): boolean {
    return !!this.io;
  }

  /** 握手 token：auth.token（可带 Bearer 前缀）优先，其次 cookie tc_token */
  private extractToken(socket: Socket): string | null {
    const auth = socket.handshake.auth as Record<string, unknown> | undefined;
    const authToken = auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      const stripped = authToken
        .trim()
        .replace(/^Bearer\s+/i, '')
        .trim();
      if (stripped) {
        return stripped;
      }
    }
    return this.tokenFromCookie(socket.handshake.headers?.cookie);
  }

  private tokenFromCookie(header?: string): string | null {
    if (!header) {
      return null;
    }
    for (const part of header.split(';')) {
      const index = part.indexOf('=');
      if (index === -1) {
        continue;
      }
      const key = part.slice(0, index).trim();
      if (key !== 'tc_token') {
        continue;
      }
      const raw = part.slice(index + 1).trim();
      if (!raw) {
        return null;
      }
      try {
        return decodeURIComponent(raw) || null;
      } catch {
        return raw;
      }
    }
    return null;
  }

  /**
   * 与 HTTP 保持一致：开发放开（但不带 credentials，避免 origin:true + credentials:true 裸配），
   * 生产默认仅同源；跨域部署通过 CORS_ORIGINS（逗号分隔）显式列出来源。
   */
  private corsOptions(): { origin: boolean | string[]; credentials: boolean } {
    const raw = (process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '').trim();
    if (raw) {
      if (raw === '*') {
        return { origin: true, credentials: false };
      }
      return {
        origin: raw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        credentials: true,
      };
    }
    if (process.env.NODE_ENV === 'production') {
      return { origin: false, credentials: true };
    }
    return { origin: true, credentials: false };
  }

  private async attachRedisAdapter(io: Server): Promise<void> {
    if (!process.env.REDIS_HOST) {
      this.logger.log('Socket.IO adapter: in-memory (single instance; REDIS_HOST not configured)');
      return;
    }
    const options = RedisEnv.options();
    let pub: Redis | null = null;
    let sub: Redis | null = null;
    let timeoutHandle: NodeJS.Timeout | undefined;
    try {
      pub = new Redis({
        host: options.host,
        port: options.port,
        password: options.password,
        db: options.db,
        lazyConnect: true,
        maxRetriesPerRequest: null,
        connectTimeout: 3000,
        retryStrategy: (times) => Math.min(times * 200, 2000),
      });
      sub = pub.duplicate();
      pub.on('error', (err) => this.logger.warn(`Socket.IO redis pub error: ${String(err)}`));
      sub.on('error', (err) => this.logger.warn(`Socket.IO redis sub error: ${String(err)}`));
      const timeout = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error('redis connect timeout')), 3000);
        timeoutHandle.unref?.();
      });
      await Promise.race([Promise.all([pub.connect(), sub.connect()]), timeout]);
      io.adapter(createAdapter(pub, sub));
      this.pubClient = pub;
      this.subClient = sub;
      this.logger.log(`Socket.IO adapter: Redis (${options.host}:${options.port}/${options.db})`);
    } catch (err) {
      this.logger.warn(
        `Socket.IO Redis adapter unavailable, falling back to in-memory adapter: ${String(err)}`,
      );
      for (const client of [pub, sub]) {
        if (client) {
          try {
            client.disconnect();
          } catch {
            // ignore
          }
        }
      }
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }
}
