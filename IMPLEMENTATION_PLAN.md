# Implementation plan

Follows the spec's phase order (S31). Status per requirement lives in `docs/REQUIREMENTS_CHECKLIST.md`.

| Phase | Scope | Status | Depends on owner? |
|---|---|---|---|
| 1 Foundation | Architecture, DB, auth, admin dashboard, deploy infra, agent orchestration | **Built and tested** (deploy pending VPS) | VPS, DNS |
| 2 Catalogue | Categories ✅, product/merchant/affiliate DB ✅, validation ✅, pricing ✅, dedupe ✅, product management (admin) partial, **feed importers next** | Partial | First approved programme for real data |
| 3 Customer website | Home ✅, nav ✅, catalogue ✅, search ✅, filters partial, product page ✅, comparisons, assistant ✅ (deterministic), accounts, wishlists, alerts ✅ | Partial | — |
| 4 Integrations | Affiliate networks, suppliers, registrations, feeds, commissions, digital delivery, PayPal sandbox, supplier orders | Not started | Yes: accounts, keys, approvals |
| 5 Acquisition | 31/40 tools ✅, SEO basics ✅ (metadata, sitemap, structured data, indexability), CMS, marketing agents, email, retention, referrals | Partial | Social/email accounts |
| 6 Automation | 21/60 agent handlers ✅, schedules ✅, inter-agent tasks ✅, reporting ✅, cost controls ✅, finance ✅, owner centre ✅ | Partial | LLM key for AI agents |
| 7 Validation | Unit + integration tests ✅ (65), browser/responsive screenshots ✅, sandbox checkout, load test (50k ✅), backup restore ✅, accessibility audit | Partial | PayPal sandbox |
| 8 Production | Deploy, TLS, activate workflows | Not started | VPS, DNS, `.env` values |

## Realistic timeline (honest estimate)
- **Week 1** after a VPS exists: deploy, apply to first affiliate networks, feed importer, LLM abstraction.
- **Weeks 2–6**: programme approvals arrive (each network decides on its own schedule, typically days to weeks; some require prior traffic or sales, e.g. Amazon Associates requires qualifying sales within 180 days). First real products go live as each approval lands.
- **Months 2–6**: content and SEO compound; organic traffic is the main free channel and usually takes months. Dropshipping only after PayPal and supplier setup.
- The 50,000-product and revenue targets depend on approvals, feed access and traffic, which no amount of code can guarantee.
