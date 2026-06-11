# CareerPilot Resume and Application Automation

CareerPilot is a full-stack Next.js MVP for private career profiles, tailored ATS-friendly resume generation, compliant job discovery, user-approved application preparation, and application tracking.

The app is intentionally conservative about job application automation. It does not bypass CAPTCHA, login security, two-factor authentication, anti-bot controls, website restrictions, or platform terms. Where official APIs are unavailable, it prepares a manual/browser-assist workflow and always requires user approval before a submission is marked submitted.

## Stack

- Next.js App Router, React, TypeScript
- Tailwind CSS
- PostgreSQL with Prisma
- JWT session cookie auth with role-based access control
- Deterministic ATS/resume fallback logic with extension points for OpenAI and compliant search APIs
- Node built-in unit tests for access-control guarantees

## Quick Start

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Copy environment variables:

   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL, or use the included compose file:

   ```bash
   docker compose up -d
   ```

4. Run migrations and seed users:

   ```bash
   pnpm prisma:migrate
   pnpm seed
   ```

5. Start the app:

   ```bash
   pnpm dev
   ```

If you are running inside Codex Desktop on macOS and see a Next.js SWC signing error, put the standalone workspace Node before the app-bundled Node:

```bash
PATH=/Users/sidsmac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:/Users/sidsmac/.local/share/pnpm/bin:$PATH pnpm dev
```

This workspace includes `@next/swc-wasm-nodejs` so Next can use the wasm compiler fallback when native SWC loading is blocked.

## Interactive Demo

Set `DEMO_MODE=true`, configure `DEMO_USER_EMAIL` and `DEMO_USER_PASSWORD`, then run `pnpm seed`. The landing page and login page will show a one-click live demo button using that regular sample user. The demo opens a prefilled job search, returns safe sample jobs immediately, and supports the real select, resume generation, ATS preview, download, and application-review flow.

No administrator account is created by default. To seed one privately, set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before running `pnpm seed`. Never commit those values.

## Important Integration Notes

- Job search uses hard-coded no-key sources first where available: RemoteOK, Remotive, Arbeitnow, Jobicy, and The Muse. It automatically expands title and location variants when fewer than 20 jobs are discovered. It can also use approved provider/search APIs when configured: SerpAPI Google Jobs, Google Custom Search, Bing Web Search, or an authorized LinkedIn API endpoint. Direct public crawlers for Google, LinkedIn, and LinkedIn's guest jobs endpoint can be enabled with `JOB_DIRECT_CRAWLERS_ENABLED=true`; they do not bypass login, CAPTCHA, anti-bot, fingerprinting, or access controls. If no source returns jobs, the app returns clearly marked sample jobs so the flow can be tested.
- Resume generation uses deterministic matching by default. Set `OPENAI_API_KEY` and `OPENAI_MODEL` to call an LLM while keeping the same truthfulness constraints.
- Signup is invite-only and OTP-first: users enter name, email, and the private invite code, verify the 6-digit OTP sent to that email, then create a password. Configure `INVITE_CODE` and `NEXT_PUBLIC_INVITE_CODE` with the same value in Vercel. Configure `RESEND_API_KEY` and `EMAIL_FROM` for real inbox delivery; local `EMAIL_DEBUG_CODES=true` only shows a test code in the UI. Passwords are never sent by email.
- Browser-assist is represented as a workflow and API state machine. Connect browser automation only where allowed, and pause for user login, CAPTCHA, 2FA, unknown fields, and sensitive/legal questions.
- Autopilot records an application as submitted only after the runner callback reports submission evidence.

## Core Flows

- Public landing, login, signup, privacy, and terms pages
- Multi-section profile setup and editing
- Job search, results selection, and selected-jobs confirmation
- Per-job tailored resume generation with ATS scoring and keyword gaps
- Application preparation, missing-field drafts, and final review
- Applied jobs dashboard with filters and status actions
- Optional private operations dashboards when an administrator is explicitly configured

## Tests

```bash
pnpm test
```

The included test focuses on the most important safety boundary: regular users can only read or mutate their own data, while master admins can access admin views.

## GitHub And Vercel Deployment

Before publishing, generate a strong `SESSION_SECRET` and make sure `.env` is not committed. The `.gitignore` already excludes local environment files. Keep administrator seed values private.

### Put The Project On GitHub

From this app directory:

```bash
git init
git add .
git commit -m "Initial CareerPilot app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

Use a private repository until real user data handling, production credentials, and admin access are fully reviewed.

### Deploy On Vercel

1. Import the GitHub repository into Vercel as a Next.js project.
2. Add a production PostgreSQL database and set `DATABASE_URL` in Vercel environment variables.
3. Add `SESSION_SECRET` with at least 32 characters.
4. Set `APP_URL` to the production URL, for example `https://your-domain.com`.
5. For the portfolio demo, set `DEMO_MODE=true`, `DEMO_USER_EMAIL`, and `DEMO_USER_PASSWORD`, then run `pnpm seed` once against the production database.
6. Add email verification variables: `RESEND_API_KEY` and `EMAIL_FROM`.
7. Add AI/search integration keys only if you are using them: `OPENAI_API_KEY`, `OPENAI_MODEL`, `SERPAPI_API_KEY`, `BING_SEARCH_API_KEY`, `GOOGLE_CUSTOM_SEARCH_API_KEY`, `GOOGLE_CUSTOM_SEARCH_CX`, `LINKEDIN_JOBS_API_URL`, `LINKEDIN_JOBS_API_KEY`, `INDEED_JOBS_API_URL`, `INDEED_JOBS_API_KEY`, and `JOB_DIRECT_CRAWLERS_ENABLED`.
8. Deploy with the default build command, `pnpm build`. The build script runs production-safe Prisma migrations before compiling Next.js.
9. If you need to run migrations manually, use:

   ```bash
   pnpm prisma:migrate:deploy
   ```

Vercel will run on Linux, so the local macOS SWC signing workaround from the Quick Start section should not be needed there.

### Deploy The Autopilot Runner On Render

The runner is a separate Docker service in the `runner/` folder. It receives approved batches from Vercel at `/run`, inspects job portals with Playwright, and reports results back to CareerPilot.

Beginner path:

1. Push this repo to GitHub.
2. In Render, choose `New +` and then `Blueprint`.
3. Pick this GitHub repo.
4. Render will read `render.yaml` and create `careerpilot-runner`.
5. In Render, set:

   ```txt
   RUNNER_TOKEN=careerpilot-runner-secret-change-this
   CAREERPILOT_CALLBACK_TOKEN=careerpilot-runner-secret-change-this
   CAREERPILOT_CALLBACK_URL=https://resumebuild.store/api/autopilot/runner-callback
   RUNNER_MODE=browser_assist
   MAX_JOBS_PER_BATCH=30
   ```

6. After Render deploys, copy its URL and add this in Vercel:

   ```txt
   AUTOPILOT_RUNNER_URL=https://YOUR-RENDER-SERVICE.onrender.com/run
   AUTOPILOT_RUNNER_TOKEN=careerpilot-runner-secret-change-this
   AUTOPILOT_RUNNER_CALLBACK_URL=https://resumebuild.store/api/autopilot/runner-callback
   ```

The runner token values must match. Use a stronger secret before public launch.

### Use Your Domain

After the Vercel deployment is live, add your domain in the Vercel project domain settings. Then update your DNS records where the domain is registered. For an apex/root domain, use Vercel's recommended `A` record. For `www` or another subdomain, use the recommended `CNAME`. After DNS is verified, update `APP_URL` to the final domain and redeploy.
