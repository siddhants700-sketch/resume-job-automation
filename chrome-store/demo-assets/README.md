# CareerPilot Demo Assets

Generated video:
`careerpilot-chrome-companion-demo.webm`

Duration:
74 seconds

Purpose:
Chrome Web Store review/demo draft showing the CareerPilot login, required setup gate, extension install state, LinkedIn and Google connection flow, Autopilot approval, LinkedIn Easy Apply handoff, field filling, batch tracker progress, and pause-on-user-action state.

Safety:
The recording uses fake review data only. It does not show real passwords, OTP codes, inboxes, LinkedIn private account pages, or sensitive job-application data.

Regenerate locally:

```sh
python3 -m http.server 4321
node chrome-store/demo-assets/record-demo.mjs
```

The recorder opens `careerpilot-review-demo.html` from the local static server and writes `careerpilot-chrome-companion-demo.webm`.
