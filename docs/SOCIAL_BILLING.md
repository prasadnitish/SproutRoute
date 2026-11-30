# Social Save billing in v3 staging

AI extraction requires a registered account. The account-wide allowance covers web, iOS and the private MCP connector. Planning, ordinary shares, manual place saves, confirmed places and trip libraries use the existing free paths. No backend operation charges a payment method.

## Staging setup

Apply migrations through 042 to an isolated staging database. Enable `V3_SOCIAL_BILLING_ENABLED=true` on the Railway environment named `staging`. Local development also supports this flag outside production. Without it, AI extraction returns 503 and ordinary queueing works. An offline developer can explicitly set `V3_LOCAL_EXTRACTION_PREVIEW=true` for an unmetered local extractor. Production never runs the paid plans. Until prices, provider accounts and Sandbox verification are approved, production can only run the free tier described below.

Provisional defaults are three successful AI imports per UTC calendar month for Free and 30 for Premium. Set `V3_FREE_EXTRACTIONS` and `V3_PREMIUM_EXTRACTIONS` in staging to test different allowances. Family members with independently verified Family Sharing entitlements each receive their account allowance. Upgrading within a month increases the limit and retains usage. Downgrading preserves saved data and clamps remaining work to zero if the account has already used its free allowance. Clients render localized prices and offer eligibility from the store.

Configure a dedicated sandbox RevenueCat project with entitlement `premium`, App Store subscriptions, and the signed-in Supabase user UUID as the App User ID. Supply server-only `REVENUECAT_SECRET_API_KEY` (v1) and a random `REVENUECAT_WEBHOOK_AUTH` matching the entire configured Authorization header. Configure `POST /api/v1/billing/revenuecat` for SANDBOX events including transfers. The handler verifies the header, reads current subscriber information from RevenueCat, checks the App Store sandbox subscription, refund and grace status, then persists provider observation time and expiry. Repeated or out-of-order deliveries cannot overwrite a newer observation. Production purchases are outside this integration.

Configure a daily staging cron running `node scripts/reconcile-social-billing.mjs`. It refreshes known customer mirrors, trims extraction replay data older than the previous UTC calendar month, logs aggregate counts, and exits nonzero on failure. Retry failed runs. Purchase/restore calls the authenticated refresh endpoint to recover first purchases missed by webhooks. An interrupted first purchase without a webhook or refresh requires Restore Purchases. After merging accounts, restore subscriptions under the destination account. The merge transfers usage and resolves entitlement ownership through RevenueCat.

## API contract

- Authenticated `GET /api/v1/social-save/billing` returns `{plan,limit,freeLimit,premiumLimit,used,remaining,resetsAt,purchasable}`. `purchasable` is `true` in staging and `false` in the production free tier. Remaining includes in-flight reservations. Used counts completed requests with one or more candidates. Refresh with `POST /api/v1/social-save/billing/refresh` after purchase or restore. Both routes return 404 when billing is off.
- `POST /api/v1/social-save/extract` accepts `{requestId,source,text?}`. Keep the same UUID across retries of the same operation. The private MCP tool requires the same key when `extractNow=true`. A server transaction reserves capacity, permits only one concurrent execution per key, and replays completed responses. Empty or failed extractions consume zero. A lost worker's reservation expires after ten minutes. A matching retry after a lost commit recovers the stored result. Plain MCP queues never reserve.
- Exhaustion returns HTTP 429 with `EXTRACTION_LIMIT_REACHED`. Active duplicates return 409 `EXTRACTION_IN_PROGRESS`. Changed input for an existing key returns 409 `EXTRACTION_ID_CONFLICT`. MCP returns structured tool errors. Saved items remain available after any denial. Rate and provider spend limits apply independently.
- Billing tables and functions allow only the backend service role. Account deletion cascades to both. Account merge retains completed usage, waits for active source reservations, and requires fresh identity proof.

## Production free tier

Production can give every signed-in account a small monthly allowance of AI extractions with no plans, purchases or RevenueCat. It is off until you set one variable.

**What it does.** Each account gets `V3_FREE_EXTRACTIONS` successful extractions (default 3) per UTC calendar month, shared by web, iOS and the private MCP connector. The same `billing_reserve` and `billing_finish` database functions meter it as in staging, so a repeated request ID is never charged twice, a failed model call or an extraction with no places uses none of the allowance, and concurrent requests cannot go over the limit. At the limit, `POST /api/v1/social-save/extract` returns 429 `EXTRACTION_LIMIT_REACHED`. Saving a link for review stays free.

**Modes.** The server picks one mode at startup.

| Environment | `V3_SOCIAL_BILLING_ENABLED` | `V3_FREE_EXTRACTIONS_PRODUCTION` | Mode |
| --- | --- | --- | --- |
| Local | unset | any | off |
| Local | `true` | any | full |
| Railway `staging` | unset | any | off |
| Railway `staging` | `true` | any | full |
| Production or any other Railway environment | unset | unset | off (503 `EXTRACTION_UNAVAILABLE`, as before) |
| Production or any other Railway environment | `true` | unset | off (the sandbox flag cannot enable plans there) |
| Production or any other Railway environment | any | `true` | free |

`full` is the staging and local behaviour described above and never runs in production. `V3_LOCAL_EXTRACTION_PREVIEW` and `V3_DISABLE_MODEL_CALLS` work as before. The flag must be exactly `true`.

**Differences in free mode.**

- `GET /billing` returns `plan: "free"` and sets `limit`, `freeLimit` and `premiumLimit` to the same number, plus `purchasable: false`. Staging returns `purchasable: true`. Clients should hide purchase screens when it is `false`.
- `POST /billing/refresh` returns the same usage and does not call RevenueCat.
- `POST /api/v1/billing/revenuecat` is not mounted (404). `REVENUECAT_*` variables are not read or required. Any row in `billing_entitlements` is ignored.
- Extraction requests go through `meter("extract")` in `costControl.js` like other model routes: per-device and per-IP quotas, the human check, `DAILY_SPEND_CAP_USD` and the unattested caps. Extraction is priced at `COST_EXTRACT_CENTS` (default 3.5 cents, the worst case below) and also has its own daily cap, `EXTRACTION_DAILY_CAP_USD` (default 5). When that cap is spent, extraction returns 503 `EXTRACTION_UNAVAILABLE` until 00:00 UTC and trip planning is unaffected. Every extraction request is counted, including a replay of a finished request, a request refused at the allowance limit and a failed call.

**Cost bound.** The model is `gpt-6.1-terra` at $1 per million input tokens and $5 per million output tokens (`src/backend/utils/aiCost.js`). The input limit is 12,000 characters, about 3,000 tokens, plus a system prompt of about 250 tokens. Output is capped at 6,000 tokens. One extraction therefore costs at most about $0.033: $0.003 input and $0.030 output.

- Charged extractions: accounts x `V3_FREE_EXTRACTIONS` x $0.033. At the default of 3 that is at most $0.10 per account per month, or $99 per month for 1,000 accounts that all use their full allowance on maximum-size posts.
- A typical post (a short caption and a handful of places) should cost a few tenths of a cent. That is an estimate, not a measurement. Read the real figure from `/ops/traces` (`unitCosts`, successful social extraction) after a week.
- Extractions that return no places are not charged against the allowance but still cost model spend, and a client can start them with new request IDs. Per-account counts do not bound them. Per-device (40) and per-IP (20) daily quotas and `EXTRACTION_DAILY_CAP_USD` do. At the default cap the total extraction spend cannot exceed $5 per day, about $150 per month.
- The default cap admits about 140 worst-case extractions a day, close to the 100 a day that 1,000 accounts at three each would produce. Raise `EXTRACTION_DAILY_CAP_USD` before the user base is large enough to hit it.

**Turn it on.** On the Railway production environment, set `V3_FREE_EXTRACTIONS_PRODUCTION=true` and redeploy. Optionally set `V3_FREE_EXTRACTIONS` (default 3), `COST_EXTRACT_CENTS` and `EXTRACTION_DAILY_CAP_USD`. The billing migration (041) is applied in production already. Migration 042 only adds the daily reporting counts. Do not set `V3_SOCIAL_BILLING_ENABLED` in production.

**Turn it off.** Remove `V3_FREE_EXTRACTIONS_PRODUCTION` or set it to anything other than `true`, then redeploy. Extraction returns 503 `EXTRACTION_UNAVAILABLE` and `/billing` returns 404. Stored usage rows are kept and counted again if you turn it back on in the same month.

**Receipts.** `billing_extractions` keeps each finished extraction result, including the extracted place text, for replays. Run `node scripts/reconcile-social-billing.mjs` as a daily Railway cron on production to delete rows older than the previous UTC calendar month. In free mode the script skips RevenueCat.

**Test it.** `npm test` covers the mode matrix, the response shapes, the limit, replays, failed calls, absent RevenueCat routes and the extraction cap, with injected database functions. To check a deployment, sign in as a test account and call `GET /api/v1/social-save/billing`: expect `plan: "free"`, `limit` equal to `V3_FREE_EXTRACTIONS`, and `purchasable: false`. Then post extraction requests with distinct request IDs until the fourth returns 429, and repeat the first request ID to confirm that `used` does not change. Run `node scripts/verify-billing-postgres.mjs` against a disposable database to exercise the SQL functions.

## Verification

Run `npm test` and the disposable two-or-more-connection PostgreSQL check, `node scripts/verify-billing-postgres.mjs /absolute/path/to/embedded-postgres/dist/index.js`. Install embedded-postgres in a temporary directory for that check. Use a sandbox family, restore, trial, cancellation, refund and transfer before enabling a paid offering.

Provider references: [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks), [subscriber model](https://www.revenuecat.com/docs/api-v1/customer-info-model).


## Daily reporting

Migration 042 starts transactional counts of newly saved account trips, accounts saving a trip, confirmed place inserts, and successful charged extractions. A marker records the installation day in UTC. Earlier days have unknown coverage. Edits and replayed requests do not add units. Deleting and later creating a new save counts a new operation. Guest and local-only saves remain outside these figures. Only a registered account’s latest save date is retained for deduplication. Account deletion removes this state. The historical counts contain no account identifiers or trip content.

An extraction receipt carries the grounder’s count of distinct supported claims per candidate. A confirmed candidate, its quoted tip, and its quoted family detail can contribute up to three claims. Identical claims within the candidate count once. The daily total stays unknown when an older server finalized a successful extraction without that count. The first UTC day has partial coverage from migration time. Staging and production have independent coverage and totals.

For hosted account and connector testing without AI spend, set `V3_DISABLE_MODEL_CALLS=true` on the Railway environment named `staging`. The server can boot without a provider key, Social Save returns `503 EXTRACTION_UNAVAILABLE` before reserving allowance, and manual inbox saves remain available. Remove the flag only when staging has approved provider credentials and budget.
