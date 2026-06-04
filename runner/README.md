# CareerPilot Runner

This is the small Docker service that receives approved Autopilot batches from the main CareerPilot site.

## Render Setup

Use the root `render.yaml` blueprint. That is the easiest path because Render reads the Docker settings from the repo.

If you create a Render Web Service manually instead, use:

- Runtime: Docker
- Dockerfile Path: `runner/Dockerfile`
- Docker Build Context: `runner`
- Build Command: leave blank
- Start Command: leave blank

Add these environment variables in Render:

```txt
RUNNER_TOKEN=the-same-secret-you-put-in-vercel
CAREERPILOT_CALLBACK_TOKEN=the-same-secret-you-put-in-vercel
CAREERPILOT_CALLBACK_URL=https://resumebuild.store/api/autopilot/runner-callback
RUNNER_MODE=browser_assist
MAX_JOBS_PER_BATCH=30
```

Then add this in Vercel:

```txt
AUTOPILOT_RUNNER_URL=https://YOUR-RENDER-SERVICE.onrender.com/run
AUTOPILOT_RUNNER_TOKEN=the-same-secret-you-put-in-render
```

## What It Does Today

- Accepts approved batches at `POST /run`.
- Opens each job URL with Playwright/Chromium.
- Detects portal/login/application-entry state.
- Reports the result back to CareerPilot at `/api/autopilot/runner-callback`.

It does not bypass login, OTP, CAPTCHA, anti-bot checks, or security controls. Portal-specific final-submit adapters should be added one-by-one after the provider flow is approved and tested.
