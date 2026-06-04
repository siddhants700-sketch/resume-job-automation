# CareerPilot Chrome Companion Store Package

Use `public/downloads/careerpilot-browser-companion.zip` as the Chrome Web Store upload package.

Demo video:
`chrome-store/demo-assets/careerpilot-chrome-companion-demo.webm`

Extension logo:
`chrome-store/assets/extension-logo.svg`

Large listing icon:
`chrome-store/assets/logo-png/careerpilot-extension-logo-1024.png`

## Listing

Name: CareerPilot Chrome Companion

Short description:
Connects CareerPilot to the user's approved Chrome session for LinkedIn Easy Apply assistance.

Single purpose:
The extension lets a signed-in CareerPilot user connect the CareerPilot website to their own Chrome browser session, open approved LinkedIn job pages, fill obvious application fields from the user's saved CareerPilot profile and generated resume, and report progress back to CareerPilot.

## Permission Justification

`tabs`:
Required to open or focus LinkedIn job tabs and CareerPilot tabs during an approved batch.

`storage`:
Required to store the user's CareerPilot companion token locally in Chrome so the user does not need to reconnect on every page refresh. The token is scoped to CareerPilot and expires.

`scripting`:
Required for Chrome extension operation and future controlled page adapters.

Host permissions:
`https://resumebuild.store/*` and `https://www.resumebuild.store/*` let the extension communicate with the CareerPilot website.

`https://www.linkedin.com/*` lets the extension detect LinkedIn sign-in state, open approved job URLs, fill visible Easy Apply fields, and report whether submission succeeded or needs user attention.

Localhost permissions are for development testing only. Remove them before final public Chrome Web Store submission if the listing is not intended for testers.

## Privacy Notes

The extension does not ask users for LinkedIn, Google, or job-portal passwords.

The extension does not bypass CAPTCHA, OTP, or security checks.

The extension receives only the approved job batch payload from CareerPilot, including job URL, generated resume payload, and saved profile fields needed to fill application forms.

The extension reports submission status and application evidence back to CareerPilot.

## Review Notes

Chrome Manifest V3 service workers show as "Inactive" when idle. That is expected. Chrome wakes the service worker when CareerPilot sends a message or when the extension handles a job batch.

The demo video uses fake review data and does not show real passwords, OTP codes, inboxes, LinkedIn private pages, or sensitive application data.
