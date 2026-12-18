# BuySense browser extension (Manifest V3)

Owner request 18 Dec 2026 (item 5): check alternative offers while shopping on supported sites: price comparison,
alternatives, price history, shipping / total delivered cost (on the BuySense product page) and price-drop alerts (Price Watch).

- Works on Chrome, Edge, Brave and other Chromium browsers. Firefox needs a `browser_specific_settings` id before submission.
- Supported stores: Amazon (US, IN, UK, CA, AU), Walmart, Best Buy, Target, eBay, Flipkart, Etsy (product pages only).
- Network: only `https://buysense.online` (public search + price-history endpoints, no API key). The store page is never
  modified apart from the floating BuySense panel; no affiliate tags are added to the store's links (that would break
  Amazon Associates and other programme rules).
- Privacy: sends the shortened product title and the store's country. No browsing history, no personal data, no cookies.

## Build and install
`node scripts/build-extension.mjs` writes `apps/web/public/downloads/buysense-extension.zip` (served at /downloads/…).
Developer install: unzip, open `chrome://extensions`, turn on Developer mode, "Load unpacked", pick the folder.

## Store publishing (owner actions, see OWNER_ACTIONS.md)
Chrome Web Store: one-time USD 5 developer registration in the owner's Google account, then upload the zip, privacy
practices form and screenshots. Microsoft Edge Add-ons: free Partner Center account. Firefox AMO: free account.
