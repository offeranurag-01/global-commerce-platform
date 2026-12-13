import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });
  app.use(helmet());
  app.use(cookieParser());
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.enableCors({ origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(','), credentials: true });
  app.enableShutdownHooks();
  return app;
}

if (process.env.NODE_ENV !== 'test') {
  const app = await createApp();
  await app.listen(Number(process.env.API_PORT ?? 4000), '0.0.0.0');
  console.log(`[api] listening on ${process.env.API_PORT ?? 4000}`);
}
