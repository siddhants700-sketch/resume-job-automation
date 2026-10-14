# CareerPilot Chrome Companion

CareerPilot Chrome Companion connects `resumebuild.store` to a user-approved Chrome session.

Version: 0.5.40

Normal user flow:

1. Install the extension from the Chrome Web Store.
2. Open CareerPilot and sign in.
3. Connect LinkedIn and Google.
4. Approve a batch in CareerPilot.
5. The extension opens approved LinkedIn Easy Apply jobs, re-reads the form after every Next, Review, or Submit action, and verifies that LinkedIn advanced before continuing. When Easy Apply is missing it follows the employer apply button and tries the opened portal form. It fills obvious fields from the saved CareerPilot profile and generated resume, then reports progress back to CareerPilot. Stop batch interrupts the active LinkedIn form before submission and prevents the remaining jobs from opening. Jobs removed from Autopilot are skipped immediately.

The extension does not ask for the user's LinkedIn, Google, or job-portal password. If a site asks for OTP, CAPTCHA, or a security check, the extension reports that user action is needed.

Developer install before Chrome Web Store approval:

1. Download `careerpilot-browser-companion.zip` from CareerPilot.
2. Unzip it.
3. Open `chrome://extensions` in Chrome.
4. Turn on Developer mode.
5. Click Load unpacked and select the unzipped folder containing `manifest.json`.
6. Reload CareerPilot.

## Reliability checks in 0.5.40

Resume uploads wait for visible processing to finish, avoid replacing a successfully attached file on a repeated step, and pause on upload errors. Employer confirmation detection requires application-specific language; a generic thank-you or account-created page is not submission evidence. Final submission waits up to 20 seconds for a confirmation and does not retry solely because the page changed.

Sponsorship and work authorization use explicit candidate facts independently. Missing facts are not inferred from location or a blanket default-Yes preference. Unknown conflict-of-interest declarations remain unanswered, and required fields are grouped into one review before continuing.

Run browser regressions with `node --test tests/*.test.mjs` from the repository root after installing `runner` dependencies and Playwright Chromium. These tests use local fixture forms, not real job submissions. Real employer flows still need testing in a signed-in Chrome session.

Breezy portal entry links labelled “Apply To Position” are recognized before form filling.

## Pause and resume in 0.5.40

Blocked questions are saved in Drafts and trigger a sign-in link by email when transactional email is configured. Answer the question, then use Continue this application in Autopilot to retry only that job. The companion retrieves exact job-scoped confirmed answers from the server. Keep Chrome open and the computer awake. This is a retry using saved answers and available portal sessions, not a guaranteed restoration of the exact form step. A dedicated inbound inbox and durable cloud queue are not implemented.
