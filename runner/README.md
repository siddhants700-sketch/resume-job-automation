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
- Uses portal adapters for LinkedIn Easy Apply, Workday, Greenhouse, Lever, and simple company-hosted application forms.
- Fills common profile fields, attaches the generated tailored resume PDF, submits the form, and reports success only when a portal confirmation is visible.
- LinkedIn uses the CareerPilot connected-account check, then operates Easy Apply only when the runner reaches a logged-in LinkedIn browser session.
- Workday can step through common apply/create-account flows, attach the resume, fill safe fields, and stop when a company-specific login, OTP, CAPTCHA, legal attestation, or verification gate appears.
- Reports the result back to CareerPilot at `/api/autopilot/runner-callback`.

It does not bypass login, OTP, CAPTCHA, anti-bot checks, or security controls.

## Chrome Companion

The remote Render runner cannot reuse a user's signed-in Chrome/LinkedIn session. For LinkedIn Easy Apply, use the CareerPilot Chrome Companion extension.

Product flow:

1. Open Autopilot.
2. Install the Chrome extension from CareerPilot or the Chrome Web Store.
3. Connect LinkedIn and Google.
4. Approve the batch.
5. CareerPilot sends the approved queue to the Chrome extension.

The companion:

- Polls CareerPilot for approved applications.
- Uses the user's real signed-in Chrome session for LinkedIn Easy Apply.
- Opens the browser for login, OTP, CAPTCHA, or security verification and reports needs-info instead of bypassing security checks.
- Reports submitted, failed, or needs-info status back to CareerPilot.
