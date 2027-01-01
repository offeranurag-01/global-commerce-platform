import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'], rawBody: true });
  app.use(helmet());
  app.use(cookieParser());
  // Quotation PDFs (owner item 12) and supplier catalogue files (PDF / old Excel .xls, 18 Dec): raw bytes, only for these
  // content types, max 5 MB. Everything else keeps the default parsers.
  // rawBody: true keeps the exact bytes of JSON requests as req.rawBody, for Cashfree's webhook signature (25 Dec).
  app.useBodyParser('raw', { type: ['application/pdf', 'application/vnd.ms-excel'], limit: '5mb' });
  // WhatsApp's older chats arrive as large JSON pieces (30 Dec); every other JSON request keeps the default 100 kB.
  app.useBodyParser('json', { type: (req: { url?: string; headers: Record<string, unknown> }) => (req.url ?? '').startsWith('/webhooks/whatsapp') && String(req.headers['content-type'] ?? '').startsWith('application/json'), limit: '5mb' } as never);
  app.useBodyParser('json');
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.enableCors({ origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(','), credentials: true });
  app.enableShutdownHooks();
  return app;
}
