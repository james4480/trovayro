# Trovayro — shopping without borders

Swiss-first, internationally extensible shopping intelligence. Trovayro is a working brand, not a registered trademark or verified domain. The repository may retain an earlier technical slug without changing the consumer brand.

## Run the prototype

Requires Node.js 20+; no third-party runtime dependencies or API keys.

```sh
npm test
npm run build
npm start
```

Open http://localhost:4173/. The generated static site includes an interactive English shopping search, six illustrative products, offer comparison and a local watchlist, 26 static Swiss English/German pages, category and product links, a bilingual Swiss landed-cost calculator, and an AI-compatible tool schema (JSON) at `/api/tools/calculate-swiss-landed-cost.json`. The German browse pages link to the interactive English search; full German conversational UI is a later milestone.

**Demo only:** named products, representative generated photography, offers, scores and price history are illustrative. No actual merchant feeds, prices, affiliate contracts, live shipping quotes, FX feed, AI provider or alert delivery. Do not use as purchasing advice. The import calculator is an estimate using inputs, not a binding assessment. Never infer zero shipping or duty from missing data.

## GitHub

- `.github/workflows/ci.yml`: runs tests, builds, checks JS syntax, uploads a deployable artifact.
- `.github/workflows/pages.yml`: manual opt-in demo deployment. Enable Settings → Pages → GitHub Actions if available for this repository/plan. This is not the production hosting configuration. Do not make a private business project public without owner approval.
- `SITE_BASE_PATH=/repo-name/ SITE_ORIGIN=https://owner.github.io npm run build` builds for a GitHub project Pages subpath.
- All demo HTML has `noindex,follow`, the sitemap is empty, product offer/rating rich results are intentionally suppressed, and attempting `SEO_INDEXING=1` fails safely. Before launch implement the verified production catalogue build and approve indexing.
- `npm run model` calculates a configurable illustrative unit-economics scenario.
- `npm run feed:validate -- input.csv merchant.json output.json` validates a CSV feed; it never publishes offers. Record written merchant permission, then verify GTIN/variant and shipping scope before surfacing.
- The pure landed-cost function is exported from `src/landed-cost.mjs` for deterministic AI invocation. The demo calculator runs in the browser and does not make external requests.

## Architecture and commercial plan

- [Revenue model and first 90 days](docs/COMMERCIAL.md)
- [SEO and Google Shopping/CSS strategy](docs/SEO.md)
- [Data, AI and delivery calculator architecture](docs/ARCHITECTURE.md)
- [Launch gates and brand clearance](docs/LAUNCH.md)

All primary ranking must be independent of commissions. Paid promotions must be distinct, labelled, and excluded from organic ranking.

## Source structure

```
assets/                      Optimised representative product artwork
data/catalog.demo.json        Explicitly fictional catalogue
src/                         Browser prototype, calculator and deterministic tool
scripts/                     Static build, CSV ingestion, revenue model, SEO quality gate
test/                        Deterministic regression tests
docs/                        Commercial, technical and launch playbooks
.github/workflows/           CI and manual demo deployment
```

## v0.2 — reviewable shopping pilot

The root homepage is a sourced research-snapshot pilot: three product families and six observed listing records, not a live merchant feed. `/ch/en/` retains the **separately labelled fiction/demo catalogue**. Research impressions may be cached or stale and cannot be treated as checkout-confirmed prices.

- **Search:** local matching, category and CHF budget filters are usable without API keys. Optional server-only AI match selection uses the OpenAI Responses API; set `OPENAI_API_KEY` and `OPENAI_MODEL` in a local shell, `npm run build && npm start`, then click the opt-in AI button. Default lifetime call limit is 10, configurable with `AI_CALL_LIMIT` (maximum 100). Never place API keys in public code, browser storage, or GitHub Pages. Prices, budget filtering and merchant links remain deterministic. The local server binds loopback; hosted use requires authentication, rate limiting, monitoring, and an approved budget. The hosted static preview does not invoke a model.
- **Feeds:** `npm run feed:refresh -- approved-merchant.json quarantine.json` downloads an authorised exact-host HTTPS CSV, validates it, and quarantines rows for review. Set any partner token as an environment variable named by the merchant config. It does not scrape or publish; no agreements or credentials are provisioned. Existing adapter is CHF-only; international feed adapters need merchant-specific shipping, currency and prepaid-tax fields.
- **Import:** optional indicative FX requests from Frankfurter, manual actual payment/customs rates, Swiss Post fee schedule estimate, shipping/insurance quote, foreign VAT, duty, clearance and comparison. No live carrier or merchant shipping quote is represented. The conservative clearance estimate may overestimate low-value or special conditions. The official customs exchange rate cannot be assumed equal to the reference rate.
- **Revenue:** direct source links and browser-local click export are implemented; no affiliate relationships or credited sales. Revenue scenarios and launch steps are in `docs/COMMERCIAL.md`. Production tracking requires approved partner IDs and server-side aggregated measurement, consent and verified conversions.
- **SEO:** both research and demo pages intentionally noindex. Production gates, merchant structured data and locale planning are in `docs/SEO.md`. Index product pages only after permission, identity, freshness and shipped-price verification.
- **Pages:** Settings → Pages → Build and deployment → Source: GitHub Actions; the workflow runs on main pushes or manual dispatch. Build for root or project-subpath deployment automatically via `SITE_BASE_PATH`.

## v0.3 — price comparison first

The public homepage now starts with a seven-model Swiss research catalogue, category/search/sort, retailer-by-retailer listing prices, delivered-price indicators and direct source links. The secondary tool lives at `/import/`. Paste a known German product URL or select the Garmin Edge 1050 example. Exact URL matching strips tracking parameters only; it does not infer arbitrary product variants or reuse a stale previous quote.

The importer has a dated research registry with three foreign product observations. Bike-Discount's standard Swiss shipping tariff is included conditionally; German free delivery does not imply Swiss delivery. Unknown prices and shipping are explicitly requested, or the user may choose an editable shipping scenario. Reference FX loads automatically where available; foreign VAT removal requires explicit user confirmation. Swiss tax/clearance is estimated, never represented as a guaranteed delivered charge. The public static website **cannot read arbitrary third-party product pages**. The optional localhost `/api/product-lookup` implementation accepts approved hostnames via `APPROVED_PRODUCT_LOOKUP_HOSTS`, only on-demand and with public structured single-offer markup, bounded responses, no redirects or query strings, and no automatic approval of a merchant. Never expose it without a production allowlist and access/rate limits. For production, secure licensed retailer/affiliate APIs and checkout shipping quotes are required.

## v0.4 — Discovery-first API
The catalogue no longer limits what the configured live search can find.
See [Discovery API and deployment roadmap](docs/DISCOVERY.md). Four
language routes, category routes, research-backed product pages,
conditional-discount estimates and count-weighted review summaries are
included. GitHub Pages is a static research fallback until the paid search
backend is connected; the live API operates locally with server-side
credentials. No secrets or paid API usage are enabled in the public repo.

## v0.4.2 — Hosted credential-free backend
The public website is connected to the [Cloudflare Worker health endpoint](https://trovayro-api.jamesgilbert4480.workers.dev/api/health). Coupon, review aggregation, and landed-cost calculation endpoints are hosted. Live discovery and arbitrary retailer lookup deliberately remain disabled. See [hosted API contracts and deployment instructions](docs/HOSTED_API.md). No paid search provider or API credentials have been activated.

## v0.5 — persistent catalogue
The public review site uses a hosted D1 catalogue, read-only API, and a static fallback. It accepts new operator-reviewed observations without a frontend rebuild; the public site does not crawl the web in credential-free mode. See [catalogue architecture, current evidence and next release gates](docs/CATALOGUE_V05.md).

## v0.6 — search-first comparison
Discovery no longer depends on a pre-existing product catalogue. Arbitrary
exact-model and category queries share the same result card and optional
source-backed, count-weighted review summary as saved observations.
The hosted prototype still uses explicitly labelled saved observations
because open-web search credentials and production budgets are not enabled.
See [search architecture](docs/DISCOVERY.md).

## v0.7 — controlled private live search beta
The hosted API contains a guarded OpenAI web-search route, short-lived
cache, audit/usage tracking, atomic one-at-a-time reservation, 100-call
non-renewing trial and 10-call daily cap. The owner must configure project
spend controls and two separate Worker secrets before the private beta
can call OpenAI. See [activation and budget controls](docs/LIVE_BETA.md).

## v0.7.1 — beta readiness and quota visibility
Authenticated operators can inspect setup status and refresh current quota
and estimated usage even before the provider key is available. The site
distinguishes saved observations from sourced web search evidence. No
provider call or trial quota is consumed by checking readiness; true
provider functionality must still be validated with a bounded live search.


## v0.7.2 — accessible beta authentication
Passwords may use 12–132 printable ASCII characters without spaces, without
a forced prefix. Persistent 15-minute per-client and global attempt limits
are shared by authenticated access and discovery. Existing secrets and the
100-total/10-daily budget remain unchanged. Apply db/003-beta-auth-limits.sql
before deploying. No public paid search is enabled.

## v0.7.3 — private connection diagnostics
The authenticated operator can check OpenAI model access without a generation
or web-search call, and search failures now distinguish provider authentication,
permissions, quota, parameters and evidence validation. The existing pilot
budget, authentication controls and source rules remain unchanged.
