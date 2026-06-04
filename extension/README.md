# CareerPilot Browser Companion Extension

This is the browser-side companion for CareerPilot. The normal product path is:

1. User logs into CareerPilot.
2. CareerPilot checks whether this extension is installed.
3. User connects Google and LinkedIn in CareerPilot.
4. CareerPilot unlocks the app and can open LinkedIn in the approved browser session.

## Developer Install

Until this is published in the Chrome Web Store:

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this `extension` folder.
5. Return to CareerPilot and refresh.

The extension does not ask for the user's LinkedIn password. It opens the real LinkedIn site, and the user signs in directly there.
