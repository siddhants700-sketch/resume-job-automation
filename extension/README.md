# CareerPilot Chrome Companion

CareerPilot Chrome Companion connects `resumebuild.store` to a user-approved Chrome session.

Version: 0.5.10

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
