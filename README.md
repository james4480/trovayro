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
