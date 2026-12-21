# SEO and distribution: compete for shopping intent

## A defensible search strategy
Google Shopping, merchants, Toppreise and other comparison services are established. No ranking is guaranteed. Trovayro should win long-tail high-intent searches by answering an otherwise difficult decision, using original, observed information:
- Exact model + Swiss price (e.g. Midea PortaSplit Preis Schweiz).
- Localised variants (e.g. Pixel 10 Pro 256GB Preis Schweiz) with identity, offer freshness, delivered costs, availability and verified history.
- Cross-border intent (e.g. Klimaanlage aus Deutschland in die Schweiz bestellen, import cost vs Swiss retailer, Zoll/MWST calculator).
- Decision intent (e.g. compare portable split vs classic portable AC; only publish if genuinely helpful and fact-checked).
- Buying guides with transparent test methodology. Do not claim personal tests or product ratings we have not performed.

Do not mass-generate merchant descriptions or generic AI reviews. Google explicitly identifies thin affiliate pages and copy/AI pages at scale without added value as spam. Demonstrable variant matching, historical observations, comparison tables, documented shipping, landed costs and unique analysis should drive publishing. Link labels should make destination and commercial nature clear.

## Technical architecture in this repository
Build generates static initial HTML, with meaningful titles and descriptions, crawlable anchors from categories to product routes, market and language-specific URLs, self canonical and reciprocal hreflang when an HTTPS SITE_ORIGIN is supplied. Examples:
- Switzerland German: /ch/de/product/midea-portasplit-12000-btu/
- Switzerland English: /ch/en/product/midea-portasplit-12000-btu/
- /ch/de/category/home-living/
- /ch/de/import-cost/

German/English content exists in static category/product/calculator pages. The interactive search currently operates in English, including keyword matching for some German terms. FR/IT and foreign markets require genuinely translated content and local shipping, rates, merchants, currencies and rules. Use correct language/region tags, do not automatically redirect crawlers by IP. Airport/country language should be chosen by user, not inferred without consent.

## Indexing policy (critical)
The preview has sample data and no authorised feed integration. **Every demo page intentionally emits noindex,follow.** Sitemap is empty, and no Product, Offer, rating, or fake review structured data is emitted. A noindex directive is not an access-control mechanism; repository should stay private unless owner decides otherwise.
The production publication pipeline must:
1. Require documented display permissions, exact verified identity, valid links, recent observations (default <=24 hours), two independently verified comparable merchants, stock and shipping known, and editorial signoff; stale/unknown offers are excluded.
2. Refuse indexable product pages absent original content or sufficient comparison value; never index arbitrary search/filter combinations or speculative landing pages. Canonical links must use a single clean variant URL.
3. Emit accurate, visible Product/AggregateOffer product-snippet JSON-LD only on eligible product pages. The included `scripts/seo.mjs` helper demonstrates a quality gate; it is not wired to the (mock) build. Display actual product-only price and delivered price distinctly if structured offers use product price. Never create aggregate reviews from AI scores. Structured data eligibility does not guarantee rich results.
4. Generate segmented XML sitemaps only for eligible canonical URLs, including hreflang as appropriate; validate links, status codes, structured data and mobile render. Use accurate lastmod driven by substantive observed updates.
5. Real 404/410 for missing products; redirect only true equivalent replacements. Correct canonical and redirects for domain changes. Infinite facets: allow discovery only for deliberately curated categories; noindex and canonical appropriately for other states.
6. Search Console: verify real domain, submit live sitemap, inspect representative pages, monitor indexing, Crawl Stats and product reports. Performance budgets: aim mobile LCP <=2.5s, INP <=200ms, CLS <=0.1 at p75; measure actual data, not a claimed current score. The 70 KB representative contact sheet is optimised WebP, avoid third-party scripts until needed.

## Organic results versus Google Shopping
Comparison/editorial pages where users cannot purchase directly from Trovayro should follow Product snippet guidance, not impersonate merchants or assume merchant listing eligibility. Google Merchant Center free listings and Shopping ads are separate from organic web search.
Switzerland is part of Google's **Comparison Shopping Services (CSS)** programme. Google requires, amongst other criteria, a registered business in an eligible country, publicly visible business address, a qualifying comparison website and products from at least 50 distinct merchant domains for *each* country where the CSS intends participation. Check complete and current requirements before applying; permit comparisons of merchant offers, pricing and selling conditions, transparent navigation, direct merchant links and required representational rules. CSS is a medium-term opportunity to compete within the Shopping ecosystem, subject to acceptance and merchant agreements, not a launch shortcut. Consider integration through an approved CSS partner first if commercially sensible; no external programme has been joined.

## Distribution
Connect Search Console and privacy-conscious analytics after launch; measure conversion by landing page and query intent. Build brand authority with independently grounded category buying guides and the Swiss import calculator, citation-worthy price histories, consumer newsletters and opt-in price monitoring, useful retailer/manufacturer partnerships, reputable media and community referrals. Add structured tool endpoints to improve agent interoperability when data rights allow; published factual data and accurate APIs, not spammy invented search tactics.

## Primary references
- https://developers.google.com/search/docs/appearance/structured-data/product
- https://developers.google.com/search/docs/appearance/structured-data/product-snippet
- https://developers.google.com/search/docs/essentials/spam-policies
- https://developers.google.com/search/docs/specialty/international/localized-versions
- https://developers.google.com/search/docs/fundamentals/get-started
- https://support.google.com/css-center/answer/7524491
- https://support.google.com/merchants/answer/12652686
