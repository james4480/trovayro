# v0.5 — persistent catalogue pilot

The public prototype is **Trovayro — Swiss Shopping Intelligence**. Price comparison is primary; import estimation is secondary. GitHub Pages hosts the multilingual frontend; the Cloudflare Worker exposes read-only catalogue endpoints and deterministic calculations. No external search/LLM provider is enabled. Cloudflare account usage remains subject to its existing plan.

## Current data
- 9 researched products, 19 retailer observations, 6 review observations seeded on 2026-12-21. Two new products were researched separately then inserted without rebuilding the original static snapshot. No checkout-confirmed price or merchant permission is asserted.
- Offer observations are append-only and separately dated. Unknown shipping is null; unknown source price date is null, not retrieval date. No organic ranking uplift from promotion or commission.
- Reviews aggregate by known shared pool and review count; hidden review syndication can overlap. No raw review copying, review scraping, or review-rich-result markup.
- New records are searchable through `GET /api/catalog`, `POST /api/catalog/search`, `GET /api/catalog/products/:id` and `GET /api/catalog/status`. Existing static product pages link to live database observations. Newly added products use a dynamic detail route; no indexable product URLs yet.
- Browser sends explicit search submissions to the hosted API; no external search provider receives them. Local static snapshot remains available when API fails. Source text and some dynamic status/discount messages remain English.

## Operator-controlled ingestion
Apply `db/001-catalogue.sql` to the D1 database through an authenticated operator. Generate parameterized batches using `node scripts/catalogue-ingest.mjs research <catalog.json> <review.json>` for reviewed research and `node scripts/catalogue-ingest.mjs authorized <feed.csv> <merchant.json> <identity-approvals.json>` for legitimate partner feeds. The latter requires written display permission and exact GTIN/MPN editorial approval, doesn't use a fixed domain list, and quarantines rows missing approval. Keep agreements, source credentials and approval evidence private. The public Worker has no ingestion endpoint. Read-only by application code; D1 binding itself is not a read-only security principal.

Promotion ingestion `promotionBatch` accepts reviewed merchant-domain terms, permission, explicit validity dates and conditional eligibility; expired and ambiguous offers fail closed. A verified term is not verified checkout acceptance. No promotions have been activated in production.

## Next release gates
1. Measure matching precision across at least 50 separately checked exact variants; build operator review queue and evidence/permissions audit storage.
2. Integrate an approved open-web search provider to discover retailers dynamically, subject to separate credential and budget approval. Feed and search adapters normalize evidence; neither may trust AI-generated prices or crawl without permission.
3. Add timestamped price history, stale-data refresh scheduler and independent merchant/seller checks. Use indexed search and cursor pagination before expanding catalogue materially; current candidate search bounded at 80 records, result max 40.
4. Verify site access, stock, delivered shipping scope, actual checkout tax and coupon terms; then pilot eligible affiliate partnerships, keeping commission out of organic ranking. Log consented aggregated click/conversion data, no user accounts or alert delivery yet.
5. Publish unique crawlable localized product pages only once verified identity, permission, current availability, delivered cost and editorial content meet release criteria. Noindex remains enforced; monitor search indexing and merchant programme eligibility after sign-off.
6. Import URL lookup requires an approved extraction/discovery provider; manually supplied shipping/tax assumptions remain estimates. Expand country/currency logic and carrier quote adapters only after testing with real checkouts.

No paid provider, plan upgrade, affiliate account or automatic merchant ingestion was enabled in this release.
