import 'reflect-metadata';
import { AppBootstrap, assertEnv } from '@travel/middleground';
import { AppModule } from './app.module';

async function bootstrap() {
  assertEnv({ keys: ['JWT_SECRET', 'AGENT_API_KEY'] });
  const app = await AppBootstrap.create({ module: AppModule, swaggerTitle: 'OrigoTravel App API' });
  await AppBootstrap.listen({ app, port: Number(process.env.APP_PORT || 3001) });
}

void bootstrap();
