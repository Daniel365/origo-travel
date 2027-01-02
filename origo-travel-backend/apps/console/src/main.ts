import 'reflect-metadata';
import { AppBootstrap, assertEnv } from '@travel/middleground';
import { ConsoleModule } from './console.module';

async function bootstrap() {
  assertEnv({ keys: ['CONSOLE_JWT_SECRET'] });
  const app = await AppBootstrap.create({
    module: ConsoleModule,
    swaggerTitle: 'OrigoTravel Console API',
  });
  await AppBootstrap.listen({ app, port: Number(process.env.CONSOLE_PORT || 3000) });
}

void bootstrap();
