# CareerPilot Admin — separate Render service

Deployed at https://careerpilot-private-admin.onrender.com from the separate codex/separate-admin-console branch, under admin-console/. It is not merged into the public website. It has a separate server, cookie, session secret, assets and login. Default address: http://127.0.0.1:4310.

## What works
- Sign in as `siddhants700@gmail.com` using the existing CareerPilot password, verified against the shared database's bcrypt hash. The account must already exist, be active, and have completed email verification.
- This separate console grants access through its explicit `ADMIN_EMAIL` allowlist. It does not promote or modify the public site's account role or reset its password.
- Search names, emails and IDs; paginated account listing; full user ID and account status.
- Per-user recorded input/output token totals, request count, known USD cost subtotal, unpriced request count and tracking start date.
- Masked API-key suffixes and fingerprint IDs, plus latest 100 usage events.
- No raw keys, password hashes, prompts or resume contents returned to the browser.

## Start locally
Requires Node 22+ and pnpm (or npm).

```sh
pnpm install
cp .env.example .env # only if .env does not already exist
# Edit .env privately, then:
node --env-file=.env server.mjs
```

An initial private `.env` may already exist with generated secrets. Add the SAME `DATABASE_URL` used by the production CareerPilot app. A local empty development database will not contain production users. Do not paste credentials into chat, commit them, or replace your existing production database.

`ADMIN_SESSION_SECRET` must be at least 32 random characters and must differ from the public app's session secret. `ADMIN_EMAIL` defaults to the requested owner. No default password or new admin account is created. Missing configuration shows a setup notice and disables sign-in.

The deployed service connects to the existing Neon careerpilot production database.

## Token and key history
The current main application's schema has no per-user token ledger or API-key registry. Its OpenAI integration uses a shared server-side API key. This console cannot reconstruct past token use or list keys that were never recorded. It says **not collected**, not zero, when the telemetry tables are absent. A user with no events is labelled **no recorded requests**, not zero historical consumption. Provider billing may differ from the recorded cost subtotal.

To enable FUTURE collection (not performed automatically):
1. Run `schema.sql` against the shared database. It only adds the two namespaced telemetry tables and indexes; it does not change user accounts.
2. Configure `ADMIN_INGEST_SECRET` (at least 32 random characters).
3. Integrate `collector.mjs` on the application server after an AI provider response. This integration is intentionally NOT merged into or enabled on the live website.
4. Pass the stable provider request ID as `eventId` so retries are deduplicated. Pass actual response usage, an authenticated user ID, model/provider, and cost only when known. Omit unknown cost. Use `occurredAt` for the original request time.
5. If needed, derive a user-scoped HMAC fingerprint and last-four suffix using `maskedKeyMetadata`. Use a dedicated secret kept on the caller. Do not send the raw key. Tracking a shared platform key per user describes attribution, not separate key ownership.

```js
await recordUsage({
  eventId: response.id,
  userId: authenticatedUser.id,
  provider: 'openai', model: response.model,
  inputTokens: response.usage.input_tokens,
  outputTokens: response.usage.output_tokens
}, {origin: process.env.ADMIN_TELEMETRY_ORIGIN, secret: process.env.ADMIN_INGEST_SECRET});
```

Handle collector errors with bounded retries without failing the user's completed AI action. Cost data comes from your caller; this app does not guess prices. The ingestion secret is only for a trusted server; never put it in frontend code. The console works read-only for account browsing without telemetry tables. The telemetry writer needs insert/update privileges and the schema installer needs DDL privileges.

## Independent hosting later
Deploy to a separate project/domain with HTTPS and a dedicated secret; set `ADMIN_ORIGIN` to its exact HTTPS origin and bind `HOST` to the hosting platform's interface. HTTPS origins produce Secure cookies. Keep certificate verification enabled in the PostgreSQL connection; add your provider CA if required. Do not use `sslmode=no-verify`.

This local app uses a per-process login limiter and no forwarded-IP trust. Before running multiple replicas or exposing it broadly, configure a shared rate limiter at your gateway, access logging without credentials, and an owner MFA/access gateway. Host it privately. Login, password changes, disabled accounts and verification are rechecked against the database; sessions last one hour. Logout clears the host-only cookie.

## Tests
`pnpm test` checks authorization, existing-password login, redacted data, missing telemetry, session tampering/revocation, inactive accounts, CSRF protection, rate limiting, and event validation. Database queries still require an integration check against the configured database before production use.

## Render deployment package
`Dockerfile` and `render.yaml` are ready for a **separate** Render web service on the free plan. Source branch: `codex/separate-admin-console`, root directory `admin-console`, blueprint path `admin-console/render.yaml`. This does not replace `careerpilot-runner` or change the public website.

Supply the real existing database connection, and set `ADMIN_ORIGIN` to the exact HTTPS URL assigned to the new service. Leave the existing production DATABASE_URL unchanged. If the password needs resetting, use the existing account's password-recovery flow; this app does not silently change the website password or create an unverified owner account.

## Account operations
- Suspend/reactivate ordinary users; owner and master-admin accounts are protected. The website checks is_active on authenticated requests; already-running external submissions are not cancelled.
- Send password-reset emails through the existing website endpoint, with recipient confirmation, a per-process cooldown and delivery-status checking. No reset secrets are returned to the admin browser.
- View the latest 50 application records, draft reasons/missing fields and audit events for each user. No automatic retry or external portal action is performed.
- Delete ordinary users with exact-email confirmation. Database foreign keys cascade linked records; files and external submissions are not erased. Status changes and deletion use transactions with audit records.
- Spending caps remain pending: the main app must first record usage and enforce limits before provider requests.
