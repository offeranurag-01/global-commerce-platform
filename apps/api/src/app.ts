import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] });
  app.use(helmet());
  app.use(cookieParser());
  // Quotation PDFs (owner item 12) and supplier catalogue files (PDF / old Excel .xls, 18 Dec): raw bytes, only for these
  // content types, max 5 MB. Everything else keeps the default parsers.
  app.useBodyParser('raw', { type: ['application/pdf', 'application/vnd.ms-excel'], limit: '5mb' });
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.enableCors({ origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(','), credentials: true });
  app.enableShutdownHooks();
  return app;
}
