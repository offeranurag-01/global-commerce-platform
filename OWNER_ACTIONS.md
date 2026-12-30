# Owner actions

> **Resume here (end of 13 Dec 2026):** done today: 4b email ✅, 3.1b Cuelinks API ✅ (self-test passed), PayPal sandbox ✅. **Do next, in order:** 3.2e (Amazon `AFF_AMAZON_IN`, status provisional, template) → set `AFFILIATE_ENABLED=true` → add product feeds in Admin → Feeds → continue applications in APPLICATIONS.md (Awin retry, impact.com, CJ, suppliers). End of build: make the GitHub repo private.

Things only the owner can do (identity, money, legal, accounts). Everything else is automated or in progress.
The live list is in the admin **Owner action centre** (`/admin` → Owner actions); this file is the setup checklist.

Legend: 🔴 blocks revenue · 🟠 blocks a module · 🟢 improves operations

## 1. Hosting and domain (starter: Hostinger web hosting, no VPS; details in `HOSTING_HOSTINGER.md`)
| # | Action | Why | Where | Info needed |
|---|---|---|---|---|
| 1.1 🔴 | Tell me which Hostinger plan you have (Single, Premium, Business, Cloud…) | Node.js apps run on Hostinger web and cloud plans; confirms limits | Hostinger dashboard → Hosting | Plan name |
| 1.2 🔴 | Create a free **Neon** Postgres project (Singapore region, 0.25 CU) | Hostinger web plans have no Postgres | neon.com | Pooled connection string → `DATABASE_URL` (enter it in Hostinger, never in chat) |
| 1.3 🔴 | Create the Hostinger **Web App** from the GitHub repo with the build command, entry file and environment variables in `HOSTING_HOSTINGER.md` §B | Puts buysense.online live | Hostinger → Websites → Create site → Web App | Secrets you generate |
| 1.4 🔴 | Add the 15-minute agent cron (Hostinger Cron Jobs and/or GitHub secrets `TICK_URL`, `CRON_SECRET`) | Agents run on a schedule without a background worker | §C | `CRON_SECRET` |
| 1.5 🟠 | Add GitHub secrets `DATABASE_URL` and `BACKUP_PASSPHRASE`, run the Backup workflow once | Daily verified, encrypted backups | Repo → Settings → Secrets | Passphrase (keep it safe) |
| 1.6 🟢 | Choose a notification channel for the daily 08:00 IST report and critical alerts (Telegram bot, Slack or Discord webhook) | S22, S33 | — | `OWNER_NOTIFY_WEBHOOK_URL` |
| 1.7 🟢 | Later, when traffic or catalogue size outgrows the free limits: buy a VPS and follow `DEPLOYMENT.md` | Continuous agents, bigger imports | hostinger.com → VPS | — |

## 2. Business identity and legal
| # | Action | Why | Info needed |
|---|---|---|---|
| 2.1 ✅ | Legal business details: **done 13 Dec** (Shashwatek Innovations Private Limited, Lucknow; info@buysense.online; +91-9151554418; grievance officer Anurag Srivastava), shown on Contact, About, Seller information, policies, footer and structured data | Done | — |
| 2.2 ✅ | GST: registered, GSTIN 09ABQCS6175A1Z0 (Uttar Pradesh), shown on Seller information | Done 13 Dec | — |
| 2.3 🟠 | Legal review of the 14 policy drafts at `/legal` | They are drafts, not legal advice | A lawyer's review |
| 2.5 🟠 | Lawyer check before emailing the EU/EEA, Switzerland, South Korea, China, Vietnam, South Africa or Israel (collected, never emailed; list in packages/core/src/outreach-countries.ts) | Their laws need consent even for business email, or the owner asked for a lawyer first (EU) | A lawyer's written OK per market |
| 2.6 🟠 | Sanctions screening of the named buyer and supplier (e.g. OFAC/UN/EU lists) before any deal | Country-level sanctions are blocked in code; named-party screening is not built | Who screens, and with which tool |
| 2.4 🟢 | Business email on the domain (e.g. `hello@buysense.online`) | Affiliate programmes reject free-mail applicants more often | Mail provider |

## 3. Affiliate programmes (critical path to first revenue)
Most programmes require a live site with real content, a human applicant, identity/tax forms and agreement acceptance. **I cannot accept agreements, pass KYC, or submit tax forms for you.**
| # | Action | Notes |
|---|---|---|
| 3.1 🔴 | Once the site is live, apply to 3–5 networks first (suggested start: Amazon Associates India/US, Awin, Impact, CJ, Cuelinks/EarnKaro for India) | The Affiliate Discovery agent will prepare each application's details; you submit and accept terms |
| 3.1b 🟠 | **Cuelinks**: channel "BuySense" added to your existing account (channel ID 342266), status **verified** 13 Dec (DNS TXT record on buysense.online) | After verification: Admin → Programmes → add "Cuelinks" (status approved), link template `https://linksredirect.com/?cid=342266&source=linkkit&url={encodedUrl}` with the merchant hosts you promote (e.g. flipkart.com, myntra.com, ajio.com). The channel id is public (it is in every link), so no env var is needed for it. If you create a scoped **API v3** key, put it only in Hostinger env `CUELINKS_API_KEY` (and `CUELINKS_CHANNEL_ID=342266`); the v2 key retires 31 Oct 2026, so don't use it. **Update 13 Dec:** the API key and channel id are set in Hostinger. Now press **Admin → Settings → Test Cuelinks** (signs in, searches campaigns, converts one sample link, reads transactions; changes nothing at Cuelinks). On success the Cuelinks programme becomes `integrated` and links are made through the API, so no template is needed. Then set `AFFILIATE_ENABLED=true` and tie product feeds of Cuelinks merchants to the Cuelinks programme in Admin → Feeds |
| 3.2 🔴 | Complete tax interviews (e.g. W-8BEN for US programmes) and payout details in each network | Owner-only |
| 3.2b 🟠 | When you apply to a programme, add it in **Admin → Programmes** (status `applied`). When the network approves you, set it to `approved`. Offers from a programme that is not approved are hidden automatically. After the first approval, set `AFFILIATE_ENABLED=true` in Hostinger env vars | Affiliate Link Management (A19) and Commission Tracking (A47) start once that flag is on |
| 3.2f 🟠 | **Awin API (14 Dec)**: publisher 3186699 approved, `AFF_AWIN` set. In Awin: **Toolbox → API Credentials** (ui.awin.com/awin-api) create a token → Hostinger env `AWIN_API_TOKEN`. **Toolbox → Create-a-Feed** shows your feed key → Hostinger env `AWIN_FEED_KEY`. Redeploy, then Admin → Settings → **Test and sync Awin**. Don't add Awin brands by hand: every joined advertiser (now and as the ~55 pending ones approve) is added automatically with its link template and feed | Type both values only in Hostinger |
| 3.2g 🟠 | **Admitad API (14 Dec)**: ad space BUYSENSE active. In Admitad → Settings → API (store.admitad.com/en/webmaster/account/settings/credentials/) copy the Client ID and Client secret → Hostinger env `ADMITAD_CLIENT_ID`, `ADMITAD_CLIENT_SECRET`. Redeploy, then Admin → Settings → **Test and sync Admitad**. Connected programmes are added automatically | Type the secret only in Hostinger |
| 3.2h 🟡 | **Admitad auto-join (A17, 15 Dec)**: if Admin → Owner actions shows "Admitad API app cannot join programmes yet", allow the *manage_advcampaigns* (managing affiliate programmes) scope for the API app in Admitad → Settings → API. Nothing else to do; set `AUTOMATIC_APPLICATIONS_ENABLED=false` to stop it | — |
| 3.2c 🟠 | For each approved programme whose feed does not already carry your tracking: Admin → Programmes → Links & reports → add the network's deep-link template (use `{encodedUrl}` where the product URL goes and `{publisherId}` for your id) and the merchant's hosts. Put your publisher id in a Hostinger env var named `AFF_<NAME>` (e.g. `AFF_AWIN`) and enter that name | A19 builds the links on its next run (every 6 h). The id never goes into the database or git |
| 3.2e 🟠 | **Amazon Associates India** (account created 13 Dec, tag `buysense05-21`): in Hostinger env add `AFF_AMAZON_IN=buysense05-21`. In Admin → Programmes → Amazon Associates India → Links & reports, add a template: template `{url}`, hosts `amazon.in`, publisher id env `AFF_AMAZON_IN`, id parameter `tag` (gives `https://www.amazon.in/dp/…?tag=buysense05-21`). Links only appear once the programme status is `provisional` (Amazon lets you promote while it reviews you; it needs 3 qualifying sales within 180 days) or `approved` | Status `applied` keeps Amazon links off. Choosing `provisional` is your decision |
| 3.2d 🟢 | Monthly: export the transactions/commissions CSV from each network and upload it under Admin → Programmes → Links & reports | Commission Tracking (A47) reconciles it, flags stuck or reversed commissions and reminds you when a report is overdue. Network reporting APIs can replace this once approved |
| 1.9 🔴 | **Agent tick via Hostinger cron (14 Dec).** GitHub's 15-minute schedule ran only twice between 13 Dec 11:25 and 14 Dec 05:16 UTC, so agents and the Admin → Agents states went stale. In hPanel → Advanced → **Cron Jobs**, add every 15 minutes (`*/15 * * * *`): `curl -fsS -m 150 -X POST -H "x-cron-secret: <your CRON_SECRET value>" https://buysense.online/internal/tick`. Type the secret there yourself. The GitHub workflow stays as a backup | No duplicate runs: ticks share a database lock and run each agent once per cron window |
| 3.3 🟠 | After approval, register each programme's product feed in **Admin → Feeds** (URL, market, what authorises its use). If the feed needs a key, add it in Hostinger env vars as `FEED_<NAME>` and enter that name in the form | Product Discovery (A06) imports it on the next tick; products then go through categorisation, compliance screen and scoring |
| 3.3b 🟢 | Coupon tool (T16): when a network you are approved with offers a voucher/coupon feed (Awin, Impact, CJ, Cuelinks all have one), tell me which; the tool goes live on that feed only | Until then the tool shows "awaiting approved voucher feeds" with no link |
| 3.4 🟢 | Decide `AUTOMATIC_APPLICATIONS_ENABLED` | Default off. Even when on, the agent only submits where the programme permits automated applications |

## 4. Payments (only for dropshipping / digital sales; affiliate works without this)
| # | Action | Notes |
|---|---|---|
| 4.1 🟠 | PayPal Business account, verified (owner's chosen provider) | **Known limit:** PayPal shut down domestic payments in India in 2021, so an Indian PayPal account can take payments from buyers **outside India** only. Indian buyers cannot pay by PayPal; for India the site shows affiliate offers only until another option is approved by you. International receipts need the purpose code and export documentation PayPal asks for |
| 4.2 🟠 | Create a PayPal REST app (developer.paypal.com → Apps & Credentials, **Sandbox** first). Add a webhook to `https://buysense.online/api/webhooks/paypal` for events PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.DENIED, PAYMENT.CAPTURE.REFUNDED, PAYMENT.CAPTURE.REVERSED, CUSTOMER.DISPUTE.CREATED. Put the values in Hostinger's environment variables (not in chat) | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_ENV=sandbox` |
| 4.2b 🟠 | Admin → Settings → **Test PayPal sandbox**: checks your keys, creates an unapproved USD 1.00 sandbox order and checks the webhook URL/events. Send me the ✓/✗ lines | Proves the PayPal connection from the live server (AC23, part 1) | — |
| 4.3a 🟠 | In Admin → Settings: tick the direct-sales readiness items when true, set a maximum order value, and switch on the countries you will ship to; then set `DROPSHIPPING_ENABLED=true` | The checkout stays closed until every item is confirmed (S7.6) | — |
| 4.3 🟠 | Decide refund/return terms and funding limits for supplier orders | Required before `DROPSHIPPING_ENABLED` (S7 activation gate) |
| 4.5 🟠 | **BillDesk** merchant application (for buyers in India), when you are ready | Needs company/GST/bank KYC with BillDesk. After approval send me the UAT (test) credentials and the API documentation BillDesk provides; I build and test against UAT, then you turn on `BILLDESK_ENABLED` | `BILLDESK_MERCHANT_ID`, `BILLDESK_CLIENT_ID`, `BILLDESK_SECRET` |
| 4.4 🟠 | Live switch: only after sandbox tests pass, set `PAYPAL_ENV=live` **and** `PAYPAL_LIVE_ENABLED=true` | Two separate switches by design |
| 4.6 🟠 | **Cashfree** (India, our own jars and plants; owner chose it 25 Dec 2026). Sign up at cashfree.com as Shashwatek Innovations Pvt Ltd: company PAN, CIN, certified MOA and AOA, board resolution naming the signatory, signatory's PAN or Aadhaar, KYC of owners above 10%, registered office address, current account and IFSC (typed by you into Cashfree only). Risk: Cashfree's rules exclude dropshipping, so apply for our own products | Code is ready and off (PR "India checkout"). |
| 4.7 ✅ | Figures in `packages/core/src/own-products-in.ts` INDIA_SHOP: **set 25 Dec**: GST 5% jars, 0% plain live plants; delivery Rs 99 for one item, Rs 299 for 2-5 items, WhatsApp above 5. Still open: GST for terrariums and plants in decorative pots (CA) | Those items stay on WhatsApp until a rate is set |
| 4.8 🟠 | In Hostinger: `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` (sandbox first), then `CASHFREE_CHECKOUT=admin`; in Cashfree add the webhook `https://buysense.online/api/india-checkout/webhook` and whitelist buysense.online. Make one real payment signed in as Admin, then production keys + `CASHFREE_ENV=production` + `CASHFREE_CHECKOUT=on` | Paid India orders: Admin API `/api/admin/india-orders` and an email to you |

## 4b. Email (Hostinger mailbox info@buysense.online) — decided 13 Dec
| # | Action | Notes |
|---|---|---|
| 4b.1 🔴 | In Hostinger → Websites → buysense.online → **Environment variables**, add `SMTP_USER` = `info@buysense.online` and `SMTP_PASSWORD` = the mailbox password (type it there yourself; never send it in chat or email). Redeploy | Host `smtp.hostinger.com`, port 465 (SSL) are the defaults, nothing else needed |
| 4b.2 🔴 | Deliverability DNS: in hPanel → **Emails** → buysense.online, open the domain/DNS settings and let Hostinger add its email records (MX, SPF, DKIM). Then add a DMARC TXT record: name `_dmarc`, value `v=DMARC1; p=none; rua=mailto:info@buysense.online` | SPF must include `_spf.mail.hostinger.com`; DKIM uses the `hostingermail-a/b/c._domainkey` records Hostinger provides. Without these, alerts land in spam |
| 4b.3 ✅ | **Done 13 Dec: all 5 checks passed.** Admin → Settings → **Test email**: signs in, sends a test to info@, and checks SPF, DKIM and DMARC. All lines should show ✓ | Price alerts open to visitors only once email works (they need a confirm-by-email step) |

## 5. AI and content
| # | Action | Notes |
|---|---|---|
| 5.1 🟠 | AI provider API key with a monthly spend cap set at the provider | `LLM_API_KEY`. Daily cap in the dashboard defaults to USD 1.50 |
| 5.1b 🟢 | Review summariser (T12): needs a review source we are licensed to summarise (e.g. a network's review feed, or reviews collected on BuySense after purchase). Scraping retailer reviews is not allowed | Tool shows "awaiting a licensed review source" until then |
| 5.2 🟠 | Domain verified (on the owner's Google account). Create a Google Cloud service account (enable Search Console API, JSON key), add its email as a **Full** user on the property | `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` (whole JSON), `GSC_SITE_URL=sc-domain:buysense.online`. Used by A24, A28 |

## 6. Marketing accounts (all optional, all off by default)
Business accounts and approved API apps for YouTube, Instagram/Facebook (Meta), Pinterest, LinkedIn, X; an email provider (SMTP). Each social agent stays "waiting for dependency" until its token is set **and** `SOCIAL_PUBLISHING_ENABLED=true`. Paid advertising stays at **zero** until you set a budget.

### 6a. Marketing agents — what to add in Hostinger (owner decision 14 Dec: all marketing agents on, ads Rs 100/day)
Social posts publish automatically (your decision, 14 Dec; switch in **Admin → Marketing**) once the platform tokens below are set. Ads and email campaigns still wait for your approval there.
| Agent | Works now? | What you add (Hostinger → Environment variables, then Redeploy) |
|---|---|---|
| A61 Growth | yes | nothing |
| A30 Social drafts | yes | nothing (you can copy each approved post and press "I posted it") |
| A36 Email to subscribers | after 1 env var | `EMAIL_MARKETING_ENABLED=true` (SMTP already set). Sign-up form is in the site footer, double opt-in. |
| A33 Facebook + Instagram | needs Meta | Facebook Page for BuySense; Meta app (developers.facebook.com) with Page token: `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`; for Instagram a Business account linked to the Page: `META_IG_USER_ID`; plus `SOCIAL_PUBLISHING_ENABLED=true` |
| A34 Pinterest | needs Pinterest | Pinterest business account + app with pins:write: `PINTEREST_ACCESS_TOKEN`, `PINTEREST_BOARD_ID`; plus `SOCIAL_PUBLISHING_ENABLED=true` |
| A39 Meta ads | needs Meta Ads | Ad account in **INR** with a payment method (Business Manager); system-user token with ads_management + ads_read: `META_AD_ACCOUNT_ID`, `META_ADS_ACCESS_TOKEN`, `META_PAGE_ID`; plus `PAID_ADVERTISING_ENABLED=true`. Also set an account spending limit in Ads Manager as a second guard. Cap = budget `paid_ads_daily_inr` (Rs 100). |
| WhatsApp messages (Admin → WhatsApp) | needs Meta | Meta business verification of BuySense; a WhatsApp app in the owner's Meta developer account; for the number that stays in the phone app also Meta's app review; payment method at Meta in INR. Then `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCOUNT_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_API=on` |
| Google Ads | not built | Google Ads API needs a developer token approval (takes weeks); Rs 100/day is best spent on one platform first. |
| A31 video, A32 YouTube, A35 LinkedIn | not yet | later (YouTube OAuth, LinkedIn org app approval, video provider key) |

## 7. Suppliers (dropshipping)
Accounts exist (14 Dec) for CJdropshipping, Printful and Printify under info@buysense.online. Product sync is built (read-only; it never places orders). Enter keys only in Hostinger → Environment variables, never in chat.

| # | Action | Where | Env var |
|---|---|---|---|
| 7.1 🟠 | CJdropshipping API key; add the products you want to sell to **My Products** | CJ → My CJ → Authorization → API → Generate API key | `CJ_API_KEY` |
| 7.2 🟠 | Printful private token for the store (scopes: products read, orders later); create your products in that store | developers.printful.com → Your tokens (or Printful → Settings → API) | `PRINTFUL_API_TOKEN` |
| 7.3 🟠 | Printify personal access token; create a shop of type "API / custom integration" and your products in it | Printify → My account → Connections → Personal access tokens | `PRINTIFY_API_TOKEN` (+ `PRINTIFY_SHOP_ID` if several shops) |
| 7.4 🟠 | After each key: redeploy, then Admin → Settings → **Test CJdropshipping / Printful / Printify**; send me the result lines | Admin | — |
| 7.5 🟠 | Products import only after `DROPSHIPPING_ENABLED=true` (needs 4.3 and 4.3a first). Selling prices are set by the pricing agent from cost + delivery; products with unknown delivery cost stay unpriced | Hostinger env | `DROPSHIPPING_ENABLED`, optional `SUPPLIER_SHIP_TO` (default US) |

### 7a. Powder jars (24 Dec 2026): needed before the first jar is sold
- [ ] What a filled jar costs us (jar, label, packing), to check the jar prices.
- [ ] Jars in stock, and who packs and ships them.
- [ ] MRP, batch number, packing date and expiry date filled in on every label.

## 8. Distribution: extension, AI platforms (owner 18 Dec 2026)
| # | Action | Why | Where | Cost |
|---|---|---|---|---|
| 8.1 🟢 | Register a Chrome Web Store developer account (owner's Google login), then upload `apps/web/public/downloads/buysense-extension.zip`, fill the privacy practices form (data: product name + store country only) and add 3 screenshots | Puts the BuySense extension in the Chrome store (installs today need "Load unpacked") | chrome.google.com/webstore/devconsole | One-time USD 5 |
| 8.2 🟢 | Microsoft Edge Add-ons: Partner Center account, upload the same zip | Edge users | partner.microsoft.com → Edge | Free |
| 8.3 🟢 | Firefox Add-ons (AMO) account; tell Claude so it adds the Firefox id to the manifest first | Firefox users | addons.mozilla.org/developers | Free |
| 8.4 🟢 | Apply as a merchant for ChatGPT product discovery / Instant Checkout (business identity, product feed, payments) | Products shown inside ChatGPT shopping answers | chatgpt.com/merchants | Free to apply; OpenAI decides eligibility |
| 8.5 🟢 | npm account (or org `buysense`) if you want the SDK published to npm; the SDK already downloads from /sdk/buysense.mjs | Developers install with `npm i` | npmjs.com | Free |

## 9. Supplier sources (owner 18 Dec 2026: more free, allowed ways to find suppliers)
| # | Action | Why | Where | Info needed |
|---|---|---|---|---|
| 9.1 🟢 | Create a free SAM.gov individual account (sign in with Login.gov), open Account Details and copy the **Public API Key**. Add it as GitHub secret `SAM_API_KEY`, then run Actions → "SAM supplier import" once | Adds up to 30,000 US manufacturers and wholesalers a month (name, own website, NAICS) to the free company finder; the crawler then reads contacts from their own sites | sam.gov → Sign in; github.com repo → Settings → Secrets → Actions | Key only (never paste it in chat). If SAM.gov later expires or rotates the key, update the secret |

## 10. Consultant programme (owner 21 Dec 2026)
| # | Action | Why | Where | Info needed |
|---|---|---|---|---|
| 10.1 | Verify each new consultant after checking their website or LinkedIn (an owner action appears per sign-up). | Only real consultants keep a working code. | Admin → Procurement → Consultants | A short note of what you checked |
| 10.2 | Agree each consultant's share in writing per deal before it closes (no fixed %), and pay it by hand once our fee is received. No payout is automated. | Owner card 21 Dec: agreed per deal. | Email / Bank / PayPal | Agreed share, consultant's payment and tax details |
