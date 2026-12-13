import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { createPool } from '@gacp/db';
import { POOL } from './db.js';
import { AuthController, AdminGuard } from './auth.js';
import { AdminController } from './admin.controller.js';
import { PublicController } from './public.controller.js';
import { CheckoutController } from './checkout.controller.js';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 120) }])],
  controllers: [AuthController, AdminController, PublicController, CheckoutController],
  providers: [
    { provide: POOL, useFactory: () => createPool() },
    AdminGuard,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
