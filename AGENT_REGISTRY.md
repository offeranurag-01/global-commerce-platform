# Agent registry

Generated from `packages/core/src/agents.ts` by `scripts/gen-agent-registry.mjs`. Do not edit by hand.

**61 of 64 agents have implemented handlers.** The rest run as `disabled` with the reason "handler not implemented yet" — they are never faked.

Schedules below are defaults (UTC unless noted). The live schedule is in `agent_definitions.schedule` and can be edited from the dashboard.

| Code | Agent | Dept | Default schedule | Requires | LLM | Financial | Handler |
|---|---|---|---|---|---|---|---|
| A01 | CEO Agent | executive | `0 2 * * *` | — | yes | no | ✅ implemented |
| A02 | COO Agent | executive | `0 * * * *` | — | no | no | ✅ implemented |
| A03 | CFO Agent | executive | `30 1 * * *` | — | no | no | ✅ implemented |
| A04 | CTO Agent | executive | `0 */6 * * *` | — | no | no | ✅ implemented |
| A05 | CMO Agent | executive | `0 3 * * 1` | — | yes | no | ✅ implemented |
| A06 | Product Discovery | product_research | `*/15 * * * *` | at least one authorised product feed configured | no | no | ✅ implemented |
| A07 | Trend Research | product_research | `0 */6 * * *` | — | no | no | ✅ implemented |
| A08 | Competitor Research | product_research | `45 */2 * * *` | — | no | no | ✅ implemented |
| A09 | Product Validation | product_research | `*/30 * * * *` | — | no | no | ✅ implemented |
| A10 | Product Categorisation | product_research | `*/30 * * * *` | — | no | no | ✅ implemented |
| A11 | Duplicate Detection | product_research | `15 * * * *` | — | no | no | ✅ implemented |
| A12 | Product Listing | product_research | `0 */2 * * *` | — | no | no | ✅ implemented |
| A13 | Product Image Management | product_research | `0 * * * *` | — | no | no | ✅ implemented |
| A14 | Inventory Monitoring | product_research | `0 * * * *` | — | no | no | ✅ implemented |
| A15 | Dynamic Pricing | product_research | `0 */6 * * *` | — | no | no | ✅ implemented |
| A16 | Affiliate Discovery | partnership | `0 5 * * *` | — | no | no | ✅ implemented |
| A17 | Affiliate Registration | partnership | `0 6 * * *` | env `ADMITAD_CLIENT_ID`; env `ADMITAD_CLIENT_SECRET` | no | no | ✅ implemented |
| A18 | Affiliate Approval Monitor | partnership | `*/15 * * * *` | env `SMTP_PASSWORD` | no | no | ✅ implemented |
| A19 | Affiliate Link Management | partnership | `0 */6 * * *` | flag `AFFILIATE_ENABLED` | no | no | ✅ implemented |
| A20 | Supplier Discovery | partnership | `0 7 * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |
| A21 | Supplier Performance | partnership | `0 */6 * * *` | flag `DROPSHIPPING_ENABLED` | no | no | ✅ implemented |
| A22 | Commission Optimisation | partnership | `0 8 * * 1` | — | no | no | ✅ implemented |
| A23 | Technical SEO | seo | `0 9 * * *` | — | no | no | ✅ implemented |
| A24 | Keyword Research | seo | `0 10 * * *` | env `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` | no | no | ✅ implemented |
| A25 | Content Writing | seo | `0 11 * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |
| A26 | Content Verification | seo | `30 11 * * *` | — | no | no | ✅ implemented |
| A27 | Internal Linking | seo | `0 12 * * *` | — | no | no | ✅ implemented |
| A28 | Search Performance | seo | `30 2 * * *` | env `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` | no | no | ✅ implemented |
| A29 | International SEO | seo | `0 14 * * *` | — | no | no | ✅ implemented |
| A30 | Social Media Manager | marketing | `0 */4 * * *` | — | no | no | ✅ implemented |
| A31 | Short Video Production | marketing | `0 15 * * *` | flag `SOCIAL_PUBLISHING_ENABLED`; env `VIDEO_PROVIDER_KEY` | yes | no | ⏳ not yet |
| A32 | YouTube Management | marketing | `0 16 * * *` | flag `SOCIAL_PUBLISHING_ENABLED`; env `YOUTUBE_OAUTH_REFRESH_TOKEN` | no | no | ⏳ not yet |
| A33 | Instagram and Facebook | marketing | `30 * * * *` | flag `SOCIAL_PUBLISHING_ENABLED`; env `META_PAGE_ID`; env `META_PAGE_ACCESS_TOKEN` | no | no | ✅ implemented |
| A34 | Pinterest Marketing | marketing | `30 * * * *` | flag `SOCIAL_PUBLISHING_ENABLED`; env `PINTEREST_ACCESS_TOKEN`; env `PINTEREST_BOARD_ID` | no | no | ✅ implemented |
| A35 | LinkedIn Marketing | marketing | `0 19 * * 1-5` | flag `SOCIAL_PUBLISHING_ENABLED`; env `LINKEDIN_ACCESS_TOKEN` | no | no | ⏳ not yet |
| A36 | Email Marketing | marketing | `45 * * * *` | flag `EMAIL_MARKETING_ENABLED`; env `SMTP_PASSWORD` | no | no | ✅ implemented |
| A37 | Partnership Marketing | marketing | `0,15,30,45 * * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |
| A38 | Referral Management | marketing | `0 22 * * *` | — | no | no | ✅ implemented |
| A39 | Advertising Management | marketing | `15 * * * *` | flag `PAID_ADVERTISING_ENABLED`; env `META_ADS_ACCESS_TOKEN`; env `META_AD_ACCOUNT_ID`; env `META_PAGE_ID` | no | no | ✅ implemented |
| A40 | AI Shopping Assistant | customer_ops | `15 * * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |
| A41 | Customer Support | customer_ops | `event` | — | no | no | ✅ implemented |
| A42 | Order Management | customer_ops | `event` | flag `DROPSHIPPING_ENABLED`; env `PAYPAL_CLIENT_ID` | no | yes | ✅ implemented |
| A43 | Shipping Management | customer_ops | `0 * * * *` | flag `DROPSHIPPING_ENABLED` | no | no | ✅ implemented |
| A44 | Return Management | customer_ops | `event` | — | no | yes | ✅ implemented |
| A45 | Customer Retention | customer_ops | `*/15 * * * *` | — | no | no | ✅ implemented |
| A46 | Customer Feedback | customer_ops | `0 2 * * *` | — | no | no | ✅ implemented |
| A47 | Commission Tracking | finance | `0 3 * * *` | flag `AFFILIATE_ENABLED`; commission report imported or network reporting API configured | no | yes | ✅ implemented |
| A48 | Payment Reconciliation | finance | `0 * * * *` | env `PAYPAL_CLIENT_ID` | no | yes | ✅ implemented |
| A49 | Profitability Analysis | finance | `0 4 * * *` | — | no | no | ✅ implemented |
| A50 | Business Intelligence | finance | `0 5 * * 1` | — | yes | no | ✅ implemented |
| A51 | Conversion Optimisation | finance | `0 6 * * 1` | — | no | no | ✅ implemented |
| A52 | Website Health Monitor | tech_governance | `*/15 * * * *` | — | no | no | ✅ implemented |
| A53 | Database Management | tech_governance | `0 3 * * 0` | — | no | no | ✅ implemented |
| A54 | Backup Management | tech_governance | `0 21 * * *` | — | no | no | ✅ implemented |
| A55 | Defensive Security | tech_governance | `15 * * * *` | — | no | no | ✅ implemented |
| A56 | Compliance Monitor | tech_governance | `0 1 * * 0` | — | no | no | ✅ implemented |
| A57 | Cost Control | tech_governance | `*/15 * * * *` | — | no | no | ✅ implemented |
| A58 | Data Quality | tech_governance | `0 */6 * * *` | — | no | no | ✅ implemented |
| A59 | Automation Supervisor | tech_governance | `*/15 * * * *` | — | no | no | ✅ implemented |
| A60 | Owner Reporting | tech_governance | `30 8 * * *` Asia/Kolkata | — | no | no | ✅ implemented |
| A61 | Growth Agent | executive | `15 * * * *` | — | no | no | ✅ implemented |
| A62 | Product Finder | product_research | `45 * * * *` | env `CJ_API_KEY` | no | no | ✅ implemented |
| A63 | Growth Research | marketing | `50 1 * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |
| A64 | Private Buyer Pages | partnership | `40 3 * * *` | env `LLM_API_KEY` | yes | no | ✅ implemented |

## Common properties (S19)
Every agent has: unique ID, purpose, BullMQ task queue (shared `agents` queue + `agent_tasks` table for inter-agent work), permissions, approved tools, execution schedule, error handling with retries and exponential backoff, run metrics (`agent_runs`), daily cost limit (`agent_costs`, enforced by A57), activity logs (`agent_logs`), health/state, escalation to the Owner Action Centre after final failure, pause/resume, and persistent state (`agent_definitions.persistent_state`).
