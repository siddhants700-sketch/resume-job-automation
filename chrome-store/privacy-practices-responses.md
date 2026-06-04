# Chrome Web Store Privacy Practices Responses

## Single Purpose Description

CareerPilot Chrome Companion connects the signed-in CareerPilot website to the user's approved Chrome browser session so CareerPilot can open approved LinkedIn Easy Apply job pages, fill obvious application fields from the user's saved CareerPilot profile and generated resume, and report progress back to CareerPilot.

## Host Permissions Justification

CareerPilot needs host access to `https://resumebuild.store/*` and `https://www.resumebuild.store/*` so the website can detect the installed companion, send an approved batch to the extension, and receive live progress updates.

CareerPilot needs host access to `https://www.linkedin.com/*` so the extension can open approved LinkedIn job URLs in the user's own signed-in browser session, detect whether Easy Apply is available, fill visible Easy Apply fields from the user's saved profile, attach the generated resume when a file field is visible, and report submitted, failed, or needs-user-action status back to CareerPilot.

Localhost host permissions are used only for developer testing before public release and can be removed from the public listing package if the Chrome Web Store reviewer requires it.

## Remote Code Use Justification

CareerPilot Chrome Companion does not execute remote code. All extension JavaScript is packaged inside the extension. The extension makes HTTPS API requests to CareerPilot to retrieve the user's approved job batch and to send status callbacks, but it does not download, eval, import, or execute remote JavaScript.

## Scripting Permission Justification

The `scripting` permission is used for controlled Chrome extension operation and future page-adapter support. CareerPilot uses packaged extension scripts only. It does not execute remotely hosted scripts.

## Storage Permission Justification

The `storage` permission stores the user's CareerPilot companion token and app URL locally in Chrome so the user does not need to reconnect the extension on every page refresh. The token is scoped to CareerPilot companion access and expires.

## Tabs Permission Justification

The `tabs` permission lets CareerPilot open or focus the user's approved LinkedIn job tabs and CareerPilot tabs during an approved batch. It is required so the extension can move through selected job URLs and report progress back to the CareerPilot page.

## Data Usage Certification

CareerPilot Chrome Companion uses data only to provide the extension's single purpose: connecting CareerPilot to the user's approved Chrome session for job-application assistance. The extension does not sell user data, does not use user data for unrelated advertising, does not collect passwords, and does not bypass CAPTCHA, OTP, or other security checks.

## Publisher Contact Email

Use: Siddhants700@gmail.com

After adding this email on the Chrome Web Store Developer Dashboard Settings page, complete the verification email that Google sends before publishing.
