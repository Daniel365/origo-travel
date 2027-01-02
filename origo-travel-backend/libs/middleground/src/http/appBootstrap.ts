import fastifyCookie from '@fastify/cookie';
import { INestApplication, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { GlobalExceptionFilter } from './exception.filter';
import { ResultInterceptor } from './result.interceptor';
import { JsonbSnakeInterceptor } from './jsonbSnake.interceptor';
import { setupSwagger } from './swagger';
import { ValidationErrors } from './validationExceptionFactory';

/** Shared Fastify bootstrap for both Nest apps (prefix, cookies, validation, envelope errors). */
export class AppBootstrap {
  static async create({
    module,
    swaggerTitle,
  }: {
    module: Type<unknown>;
    swaggerTitle?: string;
  }): Promise<NestFastifyApplication> {
    // Behind a reverse proxy, list its address (e.g. "loopback" or "10.0.0.0/8"); otherwise
    // rate limits see the proxy's IP and all users share them. Off by default.
    const adapter = new FastifyAdapter({ trustProxy: process.env.TRUST_PROXY || false });
    const app = await NestFactory.create<NestFastifyApplication>(module, adapter);
    await app.register(fastifyCookie);
    AppBootstrap.allowEmptyBody({ app });
    AppBootstrap.configure({ app });
    if (swaggerTitle) setupSwagger({ app, title: swaggerTitle });
    return app;
  }

  /**
   * uni.request and alova send `Content-Type: application/json` even without a body
   * (DELETE, logout), which Fastify rejects with 400. Drop the header in that case.
   */
  static allowEmptyBody({ app }: { app: NestFastifyApplication }): void {
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('onRequest', (request, _reply, done) => {
        const { 'content-length': length, 'transfer-encoding': encoding } = request.headers;
        if ((!length || length === '0') && !encoding) {
          delete request.headers['content-type'];
        }
        done();
      });
  }

  static configure({ app }: { app: INestApplication }): void {
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(ValidationErrors.pipe());
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResultInterceptor(), new JsonbSnakeInterceptor());
    app.enableShutdownHooks();
  }

  static async listen({ app, port }: { app: NestFastifyApplication; port: number }): Promise<void> {
    await app.listen({ port, host: '0.0.0.0' });
  }
}
