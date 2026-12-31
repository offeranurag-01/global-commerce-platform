import { Injectable, Module, type ExecutionContext } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { createPool } from '@gacp/db';
import { POOL } from './db.js';
import { AuthController, AdminGuard } from './auth.js';
import { AdminController } from './admin.controller.js';
import { PublicController } from './public.controller.js';
import { CheckoutController } from './checkout.controller.js';
import { IndiaCheckoutController, IndiaOrdersAdminController } from './india-checkout.controller.js';
import { WhatsappAdminController, WhatsappWebhookController } from './whatsapp.controller.js';
import { PhoneCallController } from './phone-call.controller.js';
import { AccountController } from './account.controller.js';
import { GscController } from './gsc.controller.js';
import { DivisionsController, DivisionsAdminController } from './divisions.controller.js';
import { OpportunitiesController, OpportunitiesAdminController } from './opportunities.controller.js';
import { DirectoryAdminController } from './directory.controller.js';
import { ConsultantController, ConsultantAdminController } from './consultant.controller.js';
import { NeedsAdminController } from './needs.controller.js';
import { RequirementsController } from './requirements.controller.js';
import { ListingsController } from './listings.controller.js';
import { AffiliateController, AffiliateAdminController } from './affiliate.controller.js';
import { SupplierController, SupplierAdminController, OutreachController } from './supplier.controller.js';
import { ApiV1Controller, McpController, DeveloperKeysController, DeveloperAdminController, ApiKeyGuard } from './developer.controller.js';

/**
 * Pages are rendered on the server and call this API from the same process (127.0.0.1). Those calls carry a per-process
 * token and are not rate-limited; otherwise every visitor's page views would share one 120/min budget and the
 * storefront would show empty "temporarily unavailable" states. Visitors' own requests are still limited by their IP.
 */
@Injectable()
export class SiteThrottlerGuard extends ThrottlerGuard {
  protected override async shouldSkip(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<{ ip?: string; headers: Record<string, string | undefined> }>();
    const token = process.env.INTERNAL_API_TOKEN; const got = req.headers['x-internal-render'];
    // The token is random per process and only ever sent server-to-server, so it is enough on its own: on hosts where the
    // site must call itself through its public URL (no loopback listener), the caller's IP is the proxy's, not 127.0.0.1.
    if (token && got && got.length === token.length && timingSafeEqual(Buffer.from(got), Buffer.from(token))) return true;
    return super.shouldSkip(ctx);
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 120) }])],
  controllers: [AuthController, OpportunitiesController, OpportunitiesAdminController, AdminController, PublicController, CheckoutController, IndiaCheckoutController, IndiaOrdersAdminController, PhoneCallController, WhatsappWebhookController, WhatsappAdminController, AccountController, GscController, DivisionsController, DivisionsAdminController, SupplierController, SupplierAdminController, OutreachController, ApiV1Controller, McpController, DeveloperKeysController, DeveloperAdminController, DirectoryAdminController, ConsultantController, ConsultantAdminController, AffiliateController, AffiliateAdminController, NeedsAdminController, RequirementsController, ListingsController],
  providers: [
    { provide: POOL, useFactory: () => createPool() },
    AdminGuard, ApiKeyGuard,
    { provide: APP_GUARD, useClass: SiteThrottlerGuard },
  ],
})
export class AppModule {}
