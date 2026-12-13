# Owner actions

Things only the owner can do (identity, money, legal, accounts). Everything else is automated or in progress.
The live list is in the admin **Owner action centre** (`/admin` → Owner actions); this file is the setup checklist.

Legend: 🔴 blocks revenue · 🟠 blocks a module · 🟢 improves operations

## 1. Server and domain (needed before anything runs 24/7)
| # | Action | Why | Where | Info needed |
|---|---|---|---|---|
| 1.1 🔴 | Buy a VPS: Hostinger **KVM 2** (2 vCPU, 8 GB RAM) or larger, Ubuntu 24.04 | Agents must run on a server, not in a chat session (S34) | hostinger.com → VPS | Root SSH access |
| 1.2 🔴 | Point DNS for `buysense.online` and `www` (A records) to the VPS IP | TLS certificates and the live site | Your domain registrar's DNS panel | VPS IPv4 |
| 1.3 🔴 | Run the deployment in `DEPLOYMENT.md` (or give me SSH access via a Remote Control session) | Starts all services | VPS | — |
| 1.4 🟢 | Choose a notification channel for the daily 08:00 IST report and critical alerts (Telegram bot, Slack or Discord webhook) | S22, S33 | — | `OWNER_NOTIFY_WEBHOOK_URL` |
| 1.5 🟢 | Off-site backup bucket (Backblaze B2 or Cloudflare R2, both have free tiers) | Backups currently stay on the same server | Provider console | `BACKUP_OFFSITE_TARGET` + keys |

## 2. Business identity and legal
| # | Action | Why | Info needed |
|---|---|---|---|
| 2.1 🔴 | Provide legal business details: legal name, registered address, support email, grievance officer (India IT Rules) | Policy pages (S28) and every affiliate application need them | Fill in Admin → Compliance (or send to me) |
| 2.2 🟠 | GST registration decision (needed for direct/digital sales into India and many payment setups) | S28 tax | GSTIN if registered |
| 2.3 🟠 | Legal review of the 14 policy drafts at `/legal` | They are drafts, not legal advice | A lawyer's review |
| 2.4 🟢 | Business email on the domain (e.g. `hello@buysense.online`) | Affiliate programmes reject free-mail applicants more often | Mail provider |

## 3. Affiliate programmes (critical path to first revenue)
Most programmes require a live site with real content, a human applicant, identity/tax forms and agreement acceptance. **I cannot accept agreements, pass KYC, or submit tax forms for you.**
| # | Action | Notes |
|---|---|---|
| 3.1 🔴 | Once the site is live, apply to 3–5 networks first (suggested start: Amazon Associates India/US, Awin, Impact, CJ, Cuelinks/EarnKaro for India) | The Affiliate Discovery agent will prepare each application's details; you submit and accept terms |
| 3.2 🔴 | Complete tax interviews (e.g. W-8BEN for US programmes) and payout details in each network | Owner-only |
| 3.3 🟠 | After approval, add API/feed credentials in `.env` | Agents A19 and A47 activate automatically |
| 3.4 🟢 | Decide `AUTOMATIC_APPLICATIONS_ENABLED` | Default off. Even when on, the agent only submits where the programme permits automated applications |

## 4. Payments (only for dropshipping / digital sales; affiliate works without this)
| # | Action | Notes |
|---|---|---|
| 4.1 🟠 | PayPal Business account, verified | Check current PayPal India rules for receiving international payments before relying on it |
| 4.2 🟠 | Create a PayPal REST app; give me **sandbox** Client ID/Secret first | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` |
| 4.3 🟠 | Decide refund/return terms and funding limits for supplier orders | Required before `DROPSHIPPING_ENABLED` (S7 activation gate) |
| 4.4 🟠 | Live switch: only after sandbox tests pass, set `PAYPAL_ENV=live` **and** `PAYPAL_LIVE_ENABLED=true` | Two separate switches by design |

## 5. AI and content
| # | Action | Notes |
|---|---|---|
| 5.1 🟠 | AI provider API key with a monthly spend cap set at the provider | `LLM_API_KEY`. Daily cap in the dashboard defaults to USD 1.50 |
| 5.2 🟢 | Verify the domain in Google Search Console; create a service account | `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` |

## 6. Marketing accounts (all optional, all off by default)
Business accounts and approved API apps for YouTube, Instagram/Facebook (Meta), Pinterest, LinkedIn, X; an email provider (SMTP). Each social agent stays "waiting for dependency" until its token is set **and** `SOCIAL_PUBLISHING_ENABLED=true`. Paid advertising stays at **zero** until you set a budget.

## 7. Suppliers (dropshipping)
Supplier accounts (e.g. CJdropshipping, Printful/Printify for print-on-demand) and their API keys, after you choose which to use. The supplier agent will shortlist and score candidates first.
