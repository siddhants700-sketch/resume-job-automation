# Manual Test Log

## Package

Package file:
`public/downloads/careerpilot-browser-companion.zip`

Manifest:
Chrome Manifest V3

## Tests

1. Extension loads from an unpacked folder containing `manifest.json`.
2. CareerPilot setup gate detects the installed extension after page reload.
3. CareerPilot can send a companion token to the extension without displaying the token in the UI.
4. Approve & Start triggers the Chrome companion flow.
5. Extension asks CareerPilot for approved jobs through `/api/autopilot/companion/jobs`.
6. Extension opens LinkedIn job pages in Chrome.
7. Extension reports progress back to CareerPilot's batch tracker.
8. Extension reports `needs_user_info` instead of bypassing CAPTCHA, OTP, or security verification.

## Known Review Note

The extension service worker can show as inactive in `chrome://extensions`. This is normal for Manifest V3 and does not mean the extension is broken.
