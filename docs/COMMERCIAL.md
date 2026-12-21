# Commercial model and market entry

## Proposition
**Trovayro — shopping without borders.** Start with Switzerland, where a local buyer often faces high domestic prices, fragmented comparisons, unclear cross-border shipping and surprise import costs. Serve the consumer's full decision: what fits, what variant, whether the local price is fair, whether a foreign purchase is actually cheaper landed, where to buy and whether to monitor.

The first vertical should be high-intent electronics and durable home appliances (headphones, laptops, smartphones, monitors, cooling, coffee and robot vacuums). Product IDs and exact variants make comparison attainable, average order values can be higher, and comparisons can deliver real value. Do not expand to groceries, regulated goods or ambiguous variants initially.

## Revenue streams in priority order
1. **CPA affiliate**: approved sale commission using tracked direct links; never sell the same click twice. Recognise only accepted conversions after returns and attribution. Request permission for comparison usage specifically. Start with Awin merchant feeds where approved, plus direct retailers.
2. **CPC**: negotiate cost per qualified click, explicit eligibility rules and merchant reporting. CPC replaces CPA on those clicks unless separately contracted. Start with a small paid pilot after traffic has demonstrated quality.
3. **B2B subscription**: merchant price-coverage reports, data quality and category demand; suggested test pricing CHF 99/299/799 per month tiered by scope, not a forecast. Preserve aggregate privacy and merchant data licences.
4. **Sponsored positions**: discrete, marked placements separate from organic price rank. Use `rel="sponsored"` for compensated links; no pay-to-win organic ordering. Price only after traffic measurement.
5. **CSS / managed shopping advertising**: when eligible, represent participating merchants as a Google Comparison Shopping Service. Charge an agreed managed-service fee, subscription or eligible performance model. This requires actual qualification; not automatic.
6. **Later API**: licensed product identity/offer history and landed-cost API for third parties; validate contract rights and rate-limit costs. Keep basic consumer comparison free.

## A realistic model, not a forecast
Default assumptions in `scripts/revenue.mjs`: 30% sessions click to merchant, 70% of outbound clicks are CPA eligible, 20% CPC eligible, 10% unmonetised; 4% merchant conversion, 8% returns/reversals, CHF 300 average order, 2.5% commission, 80% attribution; CHF 0.12 CPC; CHF 900 fixed technology/admin placeholder, CHF 0.005 per visit variable technology placeholder. No paid acquisition, B2B subscriptions or sponsorship assumed. CPA and CPC populations are disjoint.

| Monthly visits | Gross CHF/month | Modelled cost CHF/month | Operating contribution CHF/month |
|---:|---:|---:|---:|
| 10,000 | 536 | 950 | -414 |
| 50,000 | 2,678 | 1,150 | 1,528 |
| 100,000 | 5,357 | 1,400 | 3,957 |
| 250,000 | 13,392 | 2,150 | 11,242 |

Approximate illustrative traffic break-even: 18,531 visits per month at CHF 0.053568 revenue/visit minus CHF 0.005 variable cost, before salaries, data licences, paid acquisition, legal, taxes, payment fees and unforeseen costs. This is NOT net profit. If monthly overhead including founder labour, engineering and data is CHF 5,000, break-even rises to ~103,000 visits before extra acquisition cost. Track observed per-vertical EPC and approval rates rather than extrapolate blindly. The maximum sustainable acquisition cost under base assumptions is only ~CHF 0.049 per visit before fixed cost; avoid broad paid consumer search campaigns without measured positive contribution. Target organic, repeat use, content and referrals first.

## 90-day validation programme (targets, not existing achievements)
- Weeks 1–2: brand clearance and reserve domains; secure 3 merchant partnerships in the initial vertical; agree rights and attribution. Validate 100 exact variants, 95%+ identity accuracy in reviewed sample, zero unknown shipping treated as free.
- Weeks 3–4: production feed normalisation, freshness dashboards, low/history and stock data, verified checkout/delivery & tax logic. Target 1,000 matched products and at least two confirmed offers for 60% of initially targeted products. Establish cost per successful result and errors.
- Weeks 5–8: controlled launch of 100–300 genuinely useful product/category/comparison pages, Search Console tracking, German-first localisation. Goal: 10k monthly relevant impressions, monitor qualified clicks/CTR rather than fabricate ranks. Start importer and calculator landing pages.
- Weeks 9–12: expand only if source, completeness, revenue and trust metrics support it; target 5,000 products, 5–10 active affiliate/direct retailers, 5,000 monthly organic sessions and repeat usage. Test paid merchant pilot, not indiscriminate paid traffic.
- Longer horizon: 50 distinct qualifying merchant domains shipping to Switzerland plus Google CSS requirements; apply only once met. Consider Germany/Austria, then other markets with separate rules, merchants and currencies.

## Merchant acquisition
Ask commercial teams for permitted CSV/XML/API feeds incl. GTIN, MPN, product URL, variant, condition, CHF price inclusive VAT, stock, shipping to Switzerland and timestamp. Contract for display, cached history, images/content, rates and reporting. Prospects: MediaMarkt CH (Awin programme and hourly feed), Conrad CH (programme advertises product data and 3.5% standard commission), Samsung CH, and direct conversations with Digitec/Galaxus, Brack, Interdiscount. Do not imply approvals. Price comparison publishers may face separate eligibility rules.

Public sources:
- MediaMarkt CH: https://ui.awin.com/merchant-profile/14040
- Conrad CH: https://www.conrad.ch/de/ueber-conrad/affiliate-partnerprogramm.html
- Toppreise retailer feed requirements: https://www.toppreise.ch/haendleranmeldung
- Google CSS: https://support.google.com/css-center/answer/7524491

## Core analytics
Search success (exact variant found), useful coverage, offer freshness, shipping-confirmation rate, total-price error vs checkout, CTR and conversion, attribution rejection and returned sales, revenue per outbound click and visitor, crawl/index coverage, organic clicks by intent, retained watchlist activity, merchant retention. Do not log PII or exact address by default; consent and privacy review before event tracking. Reconcile merchant settlement rather than declare an unverified conversion.
