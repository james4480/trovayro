# Architecture and AI integration

## Main workstreams
The preview is intentionally static for portable deployment. Use a production server with a relational database, queue/cron import workers, cache and fast SSR/SSG for crawlable pages. GitHub is the source of truth; deploy preview and production separately. A CDN/edge platform can deliver pages at scale; measure hosting and AI costs before choosing infrastructure.

1. **Sources:** written merchant feed/API or approved affiliate feeds. HTTP fetch with backoff, provenance, permission records, timestamp, checksum, rate limits and contract scope. Never harvest prohibited third-party pages; respect access rules.
2. **Identity:** canonical GTIN-14, manufacturer part number, variant attributes (region, condition, size, colour, storage, keyboard layout, included accessories). GTIN check digits alone do not prove identity. Use reliable product identifiers, review ambiguous matches, never silently join variants. GTIN feed matcher in prototype validates syntax and queues results for identity review. 
3. **Offer history:** offer snapshots append with source and observation time; preserve actual availability, tax inclusion, shipping quote scope and postcode applicability, correction/tombstone events. Missing shipping or tax terms are unknown, not zero. Compare in stock and freshness first. Track delivered total separately from base price. No assumed live links.
4. **Ranking:** match exact variant and must-have user requirements, eligible delivery/stock/price freshness, known delivered cost, deterministic ranking and tradeoff evidence. Commission never changes organic ranking. Treat estimate ranges differently from confirmed totals.
5. **AI assistant:** LLM translates natural language into typed intent (category, model, currency, budget, constraints, destination country/postcode only with informed consent). Search tools retrieve approved catalogue and offer data. AI provides narrative explanation with observed sources; never invent specs, price, warranty, duty or cheapest claim. Ask a clarifying question or say unknown. Tool calls enforce data schema and max complexity; no browser automation without permitted site use and no payment authority.
6. **Alerts:** account or opt-in email, verified price observations, target threshold, consent/unsubscribe, deduplication and delivery logs. The preview only uses localStorage.

## Landed-cost tool
`calculateLandedCost(input)` in `src/landed-cost.mjs` can be called by an API/AI tool adapter. `dist/api/tools/calculate-swiss-landed-cost.json` is its tool schema, **not a running API endpoint**. Production implement authenticated or rate-limited POST handler, validated types, audit logging with minimal data, exchange-rate date/reference, carrier quote ID/timestamp and destination-specific coverage. Tool output marks missing or unconfirmed quotes as not rankable; user checkbox in demo is not a verified merchant fact.

Example for ordinary courier/post recipient-pays goods:
- Item 150 EUR net, EUR 12.50 shipping, 0.98 CHF per EUR hypothetical customs and payment rates, CHF 37.45 clearance (FOCBS worked example includes additional handling), assumed CHF 0 applicable duty. Explicitly specify foreign VAT actually paid and identified separately; if merchant refunds foreign VAT use only the actual amount paid after refund.
- Customs assessment base: CHF 196.70; approximate rounded assessment base CHF 197; 8.1% VAT estimate CHF 15.96; total CHF 212.66. Actual billing/rounding differs by customs and carrier. 
- Swiss import VAT standard rate 8.1%; reduced 2.6% only for eligible goods; tax amounts of CHF 5 or less generally not levied. Carrier fees separate; they may still apply. Duty less than CHF 5 generally not collected; actual duties depend on goods classification. Never blindly assume all goods qualify for zero duty.
- Do not double count costs already in invoice or all-inclusive checkout. Prepaid mode only with a confirmed all-inclusive export-to-CH quote. Tax-paid mail-order merchant conditions must be confirmed; 'DDP' marketing language alone is not proof that all fees are covered. 
- Payment FX vs FOCBS customs sell rate are distinct. User input in demo; build live official FX adapter and identify effective date before production. Do not infer real quote from current market FX alone.
- Obtain carrier quotes via official shipping/merchant API or transparent estimate using weight, dimensions, destination and delivery service. No automatic scraping/circumventing login or assuming free delivery. Until verified, show range or unknown instead of exact total; if shipping not offered, exclude from eligible offers and surface reason.
- Customs restrictions, mixed-rate orders, returns, excise, temporary import and in-person travel are excluded. Provide official references and no guarantee. Product legal/import compliance and tax rules need country-specific expert review.

Official references:
https://www.bazg.admin.ch/en/courier-by-post-online-shopping-mail-order-importation-companies
https://www.bazg.admin.ch/en/assessment-basis-import-tax-vat-act
https://www.bazg.admin.ch/en/onlineshopping-taxable-goods-value-example
https://www.estv.admin.ch/en/vat-mail-order-trade-and-platform-taxation

## Suggested database tables
product_variant(id, gtin14, mpn, country, attributes_json, title, editorial_status)
merchant(id, domain, supported_markets, permission_reference, source_type)
offer_observation(id, variant_id, merchant_id, observed_at, base_price, currency, vat_included, condition, stock, source_url, deeplink, shipping_status)
delivery_quote(id, offer_id, destination_country, postcode_prefix_if_allowed, currency, amount, service, tax_terms, checkout_inclusive_verified, observed_at, expiry)
price_history(variant_id, date, market, verified_low_base, verified_low_delivered, merchant_count, valid_count)
affiliate_link(merchant_id, variant_id, approved_scheme, tracking_url, compensation_model)
watchlist(user_id, variant_id, target, currency, consent, last_notification)
import_audit(run_id, merchant_id, observed_at, accepted, rejected, data_quality, hash)
business_event(anonymous_session_id, event_type, referrer_category, variant_id, timestamp, consent_state)

## International expansion
Namespace market, language and currency independently. Never apply Swiss import assumptions to Germany, UK or other destinations. Use isolated calculator adapters by jurisdiction, reviewed rulesets and effective dates. Handle transport zone, taxes, destination, warranty and price freshness separately.
