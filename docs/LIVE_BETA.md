# v0.7 – private OpenAI search-first beta

## Activation (owner enters secrets directly; never GitHub or chat)
1. Create a dedicated Trovayro project in the OpenAI API platform:
   https://platform.openai.com/settings/organization/projects
2. In that project's Limits, enable **Enforce a hard limit** and set a USD
   monthly project ceiling of $25 for the first trial (below the approved
   CHF 50 monthly target; review conversion, taxes, other fees and account
   usage). Set budget alerts, restrict model usage to gpt-6-luna where possible,
   and verify billing or credits. Do not enable open-ended automatic recharge.
   The API provider's tracked hard limit is an additional safeguard, not a
   guarantee of exact CHF invoice amounts. See
   https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform.
3. Create a project-specific API key or authorized project service account
   credential in https://platform.openai.com/api-keys. Use least necessary
   permissions for the Responses API. Never share the key in messages,
   place it in GitHub, or enter it on Trovayro's website.
4. Cloudflare dashboard → Workers & Pages → trovayro-api → Settings →
   Variables and Secrets → Add → Secret. Create OPENAI_API_KEY with the
   project key, and TROVAYRO_BETA_TOKEN with a separate high-entropy
   access password (12–132 printable ASCII characters without spaces;
   preferably 16+ random characters). The previous tvb_ prefix is optional. Generate and retain the access code in
   your password manager. Deploy/save both secrets. The owner alone holds
   them; never use the API key as the beta code.
5. GET https://trovayro-api.jamesgilbert4480.workers.dev/api/search
   should show enabled:true, mode:private-beta and requiresBetaToken:true.
   Reload https://james4480.github.io/trovayro/ and unlock with the private
   beta code. Then search Google Pixel 10 Black, Android phone, and
   headphones under CHF 250. Unlocking checks the token but does not use
   the provider. Each new uncached search consumes a pilot unit.

## Limits and architecture
- OpenAI model **gpt-6-luna**, hosted Responses web search, four tool calls
  and 7,000 generated tokens maximum per request; low reasoning effort,
  medium search context and a 55-second timeout. Source citations required.
  The model and actual coverage/quality/latency must be evaluated by live
  tests; fixture tests do not represent real search results.
- 100 uncached requests across a non-renewing pilot, 10 per UTC day, one
  active provider request at a time, 15-minute private cache. Reserve quota
  atomically in D1 before any provider call. Failures consume a unit; no
  automatic provider retry or automatic quota rollover. Cache hits after
  authentication do not consume units. No public paid search.
- A conservative local estimated cost stop at USD 20 measured through
  returned token/tool usage (not exact provider billing). If usage missing,
  record $0.20 estimate. Search tool fees currently $0.01 per call plus
  model token rates (Luna: $0.10/million standard input,
  $0.50/million output), see official docs. Actual costs can vary with
  context and billing; set the provider hard project limit separately.
- Credentials are Worker secrets; the browser sends only the beta access
  code in an Authorization header and keeps it in memory until lock/reload;
  do not include personal data in shopping queries. The provider receives
  the query and Swiss country context. Raw queries are not written to D1;
  hashed keys and source-backed result payloads are cached. Cache is served
  only before expiry and expired payloads are removed on the next uncached
  attempt (not a timed deletion guarantee). The aggregate usage table
  tracks request ID, UTC time, outcome, usage counts and estimated USD,
  not token or API key. No review text is copied.
- Operator can pause immediately by setting enabled=0 for the pilot row
  in search_beta_budget, or removing either secret. Do not reset counters
  without reviewing approved spend and actual provider usage.
- Cloudflare metadata uses keep_bindings: ["secret_text"] on subsequent
  uploads; inspect bindings by name/type only and do not print values.
  No secrets or plan upgrades are provisioned during code deployment.
- Public site keeps saved observations available without beta unlocking;
  import calculator, affiliate attribution and permanent indexing unchanged.
  Arbitrary foreign URL analysis remains disabled on the public backend.

## Validation and release
Setup migrations are db/002-search-beta.sql and db/003-beta-auth-limits.sql; the insertion is idempotent and
does not overwrite any existing quota. Unit and integration tests exercise
SQLite lease concurrency, authentication, cache, hard count caps, failure
accounting, payload limits and UI request headers with synthetic data.
The Worker is deployed with no provider key or beta token by default.
No genuine provider call is made until owner adds both and submits a search.

## v0.7.1 — private activation and usage status
If the private access token is provisioned but the OpenAI key is not,
the homepage still shows the beta unlock form. An authenticated user can
inspect readiness, remaining trial/day quota and estimated usage without
sending a shopping query or consuming a search unit. The status refresh
button rechecks configuration without requiring reload or revealing keys.
The access endpoint returns `ok:true` for an authenticated operator and
`ready:true` only when local bindings and pilot controls are present.
This is **not** verification of provider billing or API credentials; an
actual bounded search is the next validation step. Missing key, unavailable
database, missing migration and paused pilot are distinct authenticated
statuses. Public capability checks remain generic.
The quota display is refreshed after each attempted search. Cached results
remain available within their existing TTL when fresh search quotas are
exhausted. No new subscription, provider request, budget reset, or schema
migration is required to publish this release.


## v0.7.2 — simpler private beta passwords
The former mandatory prefix and 28-character total minimum are removed.
Use a unique password of 12–132 printable ASCII characters without spaces.
Punctuation is accepted, including the characters rejected by the old
pattern. Prefer a longer randomly generated password; the minimum is not a
strength guarantee. Existing passwords still work. The operator changes
only the Worker secret TROVAYRO_BETA_TOKEN, not the OpenAI key.

Authentication limits are persistent across Worker isolates and shared by
access and search: at most five failed/in-flight checks per client IP in a
15-minute window, and at most 100 globally. The attempt is reserved
atomically before comparing credentials; successful checks release their
individual reservations and do not clear failures. A flood of distributed
guesses may temporarily lock out legitimate operators; this is a deliberate
fail-closed beta safeguard, not a production-grade identity system. Expired
counters are pruned opportunistically on the next check. No raw IP, password,
guesses or provider key are placed in these tables. Client IP pseudonyms use
an independent random database key, not a password-derived verifier.
Migration 003 is idempotent; apply before deploying 0.7.2. No changes to
the existing pilot budget table or usage counters. Missing limiter storage
causes beta authentication to fail closed.

The browser transports an encoded password in the HTTPS Authorization
header only, never in a URL, body or local storage. This is encoding, not
encryption; HTTPS and Worker secret storage provide transport and storage
protection. Legacy Bearer clients remain accepted.

## v0.7.3 — diagnose provider access without a paid search
After unlocking, select **Check OpenAI connection**. The Worker makes an
authenticated GET to OpenAI model metadata for the configured model, with
an eight-second timeout. No generation or search tool is called and the
trial counters remain unchanged. Successful model access does not establish
Responses API permission, sufficient billing or web-search compatibility.
A restricted key can deny the GET even when Responses permission is granted.
Only safe, fixed diagnostic codes are reflected; raw provider errors, which
may echo secrets or query data, are not returned or logged. Failed search
attempts still consume the existing quota; when a provider response includes
usage but evidence is unusable, account for that usage rather than the
fallback estimate. The three existing failed reservations are preserved.
