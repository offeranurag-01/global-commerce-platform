# BuySense launch checklist: what only the owner can do

Written 14 Dec 2026 for selling from 15 Dec. Do the steps in order. Type every key or password into **Hostinger → Environment variables** only, never into chat. Redeploy after you change env vars.

## A. Today: products on the site (about 15 minutes, then wait for agents)
1. **Redeploy** buysense.online in Hostinger (picks up commit 9de146f or later). Check that `https://buysense.online/api/health` shows `{"ok":true}`.
2. **Set these env vars**, then redeploy:
   - `AFFILIATE_ENABLED=true`. Without it, affiliate products (Awin, Cuelinks, Admitad, Amazon) never go live.
   - `SUPPLIER_SHIP_TO=US`. Start with the US; add `GB,CA,AU` later.
   - `SHIPPING_TIME_TEXT`, in your own words. Check CJ's delivery estimate for the US first, e.g. `7–15 business days to the US`.
   - `RETURN_WINDOW_DAYS`: your return window. 30 is common; check what CJ, Printful and Printify accept from you.
   - Keep `DROPSHIPPING_ENABLED=true` and `FEEDS_PAUSED` unset or false.
3. **Wait 1–3 hours.** Agents import supplier products every 15 minutes: CJ 10 at a time, Printful and Printify 25. They then categorise, price and publish them. Affiliate products publish as soon as they score 40 or more. Supplier products publish only after section B.

## B. Before the first direct (dropshipping) sale
4. **Supplier billing:** add a payment method or top up the wallet in CJdropshipping, Printful and Printify. They charge you when you place each order.
5. **Test one supplier order:** place a single cheap CJ order to your own address. This proves ordering and payment work. Then, in **Admin → Settings → Direct-sale readiness**, tick **"Supplier ordering tested end to end"**.
6. **Returns:** read the return and defect policies of CJ, Printful and Printify. Confirm you will refund faulty or lost items yourself (our policy says so). Then tick **"Return responsibility established"**.
7. **Tax:** ask your CA about GST on exports (LUT for zero-rated exports) and any US state sales-tax duty. Then tick **"Tax requirements addressed"**.
8. **Money limits:** set **Maximum order value** (e.g. 150 USD) and tick **"Funding limits configured"**.
9. **Countries:** in **Admin → Settings → Countries**, switch on direct sales for **United States** (more later).
10. **Rehearse with the PayPal sandbox** (`PAYPAL_ENV=sandbox`, which you already have):
    - Open a product with **Buy now** and pay with a PayPal **sandbox buyer** account.
    - Check **Admin → Orders**: the order shows as paid, and the confirmation email arrives.
    - Try **Record supplier order** with a fake reference, then **Add tracking**. The shipped email arrives.
    - Click **Start refund**.
11. **Go live with PayPal:**
    - developer.paypal.com → **Live** → create a REST app.
    - Add a webhook for `https://buysense.online/api/webhooks/paypal` with the same 5 events as in sandbox.
    - Replace `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` and `PAYPAL_WEBHOOK_ID` with the live values.
    - Set `PAYPAL_ENV=live` and `PAYPAL_LIVE_ENABLED=true`, then redeploy.
    - PayPal checkout is for buyers outside India. Indian buyers wait for BillDesk (`BILLDESK_ENABLED` stays off).

## C. Every order (until automatic ordering is approved)
12. A paid order appears in **Admin → Orders** and **Owner actions**. Then:
    - Click **Show shipping address** and place the same item at the supplier ("open at supplier" link).
    - Back in Admin, click **Record supplier order** with the supplier's order number and what you paid.
    - When the supplier ships, click **Add tracking**. The customer is emailed automatically.
13. Agents remind you about:
    - orders not placed within 24 h, and again at 48 h;
    - orders with no tracking 72 h after you place them;
    - stock or cost changes on a sold item;
    - refunds still waiting in PayPal.

## D. After launch: credentials that switch on the remaining agents (optional)
| Agents | What you provide |
|---|---|
| A25 content, A40 shopping assistant, A16/A20/A37 discovery | `LLM_API_KEY` (and a daily AI budget in Settings); I build the AI layer next |
| A24 keywords, A28 search performance | Google Search Console service-account JSON → `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` |
| A13 product images | S3-compatible storage (e.g. Cloudflare R2) → `S3_ENDPOINT` and keys |
| A18 approval monitor | Mailbox IMAP URL for info@buysense.online → `BUSINESS_MAILBOX_IMAP_URL` |
| A30–A35 social posting | `SOCIAL_PUBLISHING_ENABLED=true` + tokens (Meta, Pinterest, LinkedIn, YouTube), A31 also `VIDEO_PROVIDER_KEY` |
| A36 email marketing | `EMAIL_MARKETING_ENABLED=true` (SMTP already works) |
| A17 auto applications | `AUTOMATIC_APPLICATIONS_ENABLED=true` (you still sign agreements yourself) |
| A39 paid ads | Stays off: paid ad budget is 0 until you set one |
| A08 competitor research, A38 referrals | A permitted competitor data source; a referral programme decision |

## E. When the build is complete
14. Make the GitHub repository **private** (Settings → General → Danger zone → Change visibility).
