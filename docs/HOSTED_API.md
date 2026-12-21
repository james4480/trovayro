# Trovayro v0.4.2 — hosted credential-free API

- Website: https://james4480.github.io/trovayro/
- Worker: `trovayro-api`
- Health: https://trovayro-api.jamesgilbert4480.workers.dev/api/health
- Search capabilities: https://trovayro-api.jamesgilbert4480.workers.dev/api/search

The Cloudflare Worker is stateless and does not call external services.
No secrets, database bindings, paid search providers, or deployed AI models
are configured. No Cloudflare plan or subscription was changed.
The account's billing plan could not be inspected with the granted permissions;
normal Cloudflare account usage limits and charges, if applicable, still apply.

## API contracts

All routes return JSON. POST requires an application/json body up to 32 KiB.
The browser integration allows CORS from the current project origin
`https://james4480.github.io`. CORS is not authentication or rate limiting.
The public endpoints accept ordinary direct HTTP clients. Before enabling a
metered search provider, require authenticated beta access, bot controls, a
durable global and per-user request budget, caching and cost monitoring.

| Method | Endpoint | Behaviour |
|---|---|---|
| GET | /api/health | Version, health, supported calculations |
| GET | /api/search | Explicitly reports that live discovery is disabled |
| POST | /api/search | 503; no fabricated offers or provider calls |
| GET | /api/product-lookup | Reports disabled |
| POST | /api/product-lookup | 503; no fetch of arbitrary URLs |
| POST | /api/coupon | Conditional item and delivered price if shipping is known |
| POST | /api/reviews/aggregate | Count-weighted arithmetic, known shared review pools deduplicated |
| POST | /api/landed-cost | Swiss import estimate from caller assumptions |

Example coupon request (hypothetical, no voucher validity check):

```sh
curl -X POST 'https://trovayro-api.jamesgilbert4480.workers.dev/api/coupon' \
  -H 'Content-Type: application/json' \
  -d '{"offer":{"price":1000,"currency":"CHF","shipping":10},"coupon":{"kind":"percent","value":5,"eligible":true}}'
```

Expected conditional item price CHF 950, saving CHF 50, delivered estimate CHF 960.
Unknown shipping stays null. The product page retains immediate local arithmetic
and checks the hosted calculation on explicit form submit; it never sends a
voucher code or checkout credentials.

## Deployment and testing

- Worker source: `src/worker.mjs`. Dependencies: `src/pricing-reviews.mjs`,
  `src/landed-cost.mjs`.
- REST multipart deployment metadata: `deploy/cloudflare-worker-metadata.json`.
  Upload the three modules under their basename with the metadata JSON to
  the Worker `trovayro-api`. Existing workers are not modified.
- `npm test` validates calculation, disabled discovery, CORS, request bounds,
  invalid input, and unconfirmed landed-cost safeguards.
- The GitHub Pages build points at the public Worker URL and checks its
  capabilities. Site publication and Worker deployment are currently separate
  steps. No API key is present in the frontend or GitHub source.

## Future live search

Local provider adapters from v0.4 support open-web discovery of new
products and retailers. They are deliberately **not connected to the public
Worker**. Before switching them on, add a durable budget, authentication,
query cache, content security and evidence validation, then provision
server-side credentials only after owner approval. The saved research
catalogue is a labelled fallback, not a substitute for live discovery.
