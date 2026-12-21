# Open-market discovery API — v0.4
## Operating principle
The 7-product research file is a fallback/home-page seed, not a merchant
or product boundary. The primary search submits the shopper's query to
configured providers. The AI's web search can identify products, find an
exact model/variant and discover direct merchant product pages across
domains. A second structured shopping-search adapter can widen coverage
and cross-check advertised prices. No merchant list, commission or
affiliate arrangement determines the search results.

OpenAI web-search guide: https://developers.openai.com/api/docs/guides/tools-web-search
SerpApi shopping adapter: https://serpapi.com/google-shopping-api
Neither provider guarantees comprehensive coverage, live inventory or
checkout prices. The first accepts only AI-extracted offers with actual
URL citation annotations from a completed web search, which is provenance,
not independent verification. The second uses structured fields, not AI
prices. Google shopping links are marked as shopping sources, not merchant
checkout URLs. Ambiguous groups stay separate and unknown delivery stays
unknown. Budget searches distinguish item-only price from estimated
delivered cost. No provider returns fabricated data when disabled.

## Start locally
Node >=20. With real server-side credentials, use:
```sh
# Configure secrets using environment variables or a local ignored .env.
npm install
npm test
npm run build
node --env-file=.env scripts/serve.mjs
```
Visit http://127.0.0.1:4173 (loopback only).
Required for AI web search: OPENAI_API_KEY and OPENAI_SEARCH_MODEL (a
Responses API model supporting web_search). Optional SERPAPI_KEY for
structured shopping results. Set SEARCH_CALL_LIMIT to bound requests.
The backend caches repeated searches for 10 minutes and coalesces
concurrent identical requests. No live provider calls were performed
during fixture-based tests; actual provider coverage, latency and
accuracy still require measurement.

## Initial API contracts
| Method and path | Input / output |
|---|---|
| GET /api/search | Capabilities, enabled providers, remaining session quota |
| POST /api/search | {query, locale} -> discovered models, provenance-bearing offers, budget flags, timestamp and partial failures |
| GET /api/product-lookup | Capability; approved direct lookup or cited AI web extraction |
| POST /api/product-lookup | {url} -> unique exact URL listing or null, no arbitrary network fetching |
| POST /api/coupon | {offer, coupon} -> deterministic conditional discount, savings, and delivered total if known |
| POST /api/reviews/aggregate | {records} -> count-weighted model-level rating deduplicated by known review pool |
| POST /api/landed-cost | Deterministic Swiss import estimate; unconfirmed by default |
Example: POST /api/search {"query":"headphones under CHF 250","locale":"en"}.
The API recognizes DE/FR/IT budget syntax and localizes shopping provider
queries. Price evidence is clickable. Never trust user/model-provided
ratings or prices as verified source observations.

## Hosting and cost controls
GitHub Pages is static and cannot run secrets-backed APIs. The Node
server is deliberately loopback-only and has a process/session budget.
Do not expose it as an unauthenticated paid API. Next provision a
backend service, add authenticated beta access / bot protection,
server-side global and per-user daily budgets, durable cached search
results, provider circuit breakers, privacy retention and monitoring.
Only then set PUBLIC_SEARCH_API in the frontend build to an HTTPS API
origin with explicitly permitted site CORS; never expose provider keys.

## Data-quality and monetization roadmap
1. Query intent and exact variant IDs (GTIN, MPN, region, condition).
2. Discovery from open-web AI, structured shopping, authorized distributed
   retailer feeds and direct partnerships; track first/last seen time.
3. Verify direct merchant price, tax, Switzerland shipping, seller, stock
   and return/warranty evidence; reconcile conflicting sources. Use
   direct page extraction only with merchant authorization and
   strict network/SSRF controls. Cited AI extraction is not verification.
4. Merchant and promotion terms engine: conditional prices shown
   separately; no universal newsletter discounts without valid terms.
5. Model-level review aggregation: review count weighted, known common
   pools deduplicated; independent syndicated overlap may remain.
   Do not mark up aggregated third-party ratings for Google review snippets.
6. Persist verified product/category pages from the discovered product
   graph, rather than one index page per arbitrary search phrase.
   Never index low-evidence, duplicate, volatile or synthetic product
   pages; explicit approval before enabling indexing.
7. Add affiliate deep links only where contracted and disclosed; rank
   organic offers by verified delivered total, never commission. Measure
   referral revenue against model calls, verification, and hosting cost.

Current beta: static catalogue cards and separate persisted product
pages have observed review snapshots and hypothetical coupon calculations.
Dynamic discovery results are rendered on the search page; creating
permanent verified product pages for arbitrary results needs persistent
identity and a verification pipeline. Language routes EN/DE/FR/IT include
localized core labels; source notes and some dynamic copy remain English.

## v0.6 — search-first output, not catalogue-first
Do not seed 100–200 products as a dependency for search launch. Arbitrary
searches (including new models and new merchants) should call the enabled
discovery provider first, without a product-ID constraint. The database is
an optional cache, historical observation store, and eventual SEO catalogue.
If discovery is disabled, explicitly label fallback as saved observations;
missing exact variants must not return unrelated products based just on colour.

Each search returns a list of distinct product variants. One exact query
(e.g. Google Pixel 10 Black) may produce one card per matching storage
configuration; a category query (Android phone) may produce multiple model
cards. Both discovery and saved results use the same comparison renderer:
name, precise variant, advertised CHF item price, estimated/listed delivered
total separately, sourced count-weighted product rating, review count, offer
rows with retailer evidence and expandable rating sources. Rating sort places
missing ratings last. No store-level or editorial rating is included. Only
cited review aggregates with explicit count, 5-point scale, product scope
and model/exact-variant scope are accepted from the AI adapter. One group per
domain and explicitly reported shared pools are deduplicated; undisclosed
syndication can overlap. The structured shopping adapter does not promote
ambiguous ratings into product scores. Prices and review aggregates extracted
by AI are cited, not independently verified. No raw reviews are copied.

Exact and broad query integration tests use synthetic provider responses
only; no fixture offers or ratings are shown on the public site. No provider
was activated or credential used in production. Define a budget, protected
beta access, and request quotas before enabling a paid provider. Prioritize
real discovery pilot accuracy/coverage, not manual catalogue expansion, then
persist verified useful records for historical prices and indexable pages.
