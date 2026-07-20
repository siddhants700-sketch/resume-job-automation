import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("drafts can be removed with their non-submitted queue attempt", async () => {
  const route = await readFile(new URL("../src/app/api/drafts/[id]/route.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../src/app/(workspace)/drafts/page.tsx", import.meta.url), "utf8");
  const button = await readFile(new URL("../src/components/draft-remove-button.tsx", import.meta.url), "utf8");

  assert.match(route, /export async function DELETE/);
  assert.match(route, /applicationDraft\.deleteMany/);
  assert.match(route, /application_status: \{ not: "submitted" \}/);
  assert.match(route, /status: "saved"/);
  assert.match(page, /DraftRemoveButton/);
  assert.match(button, /method: "DELETE"/);
});

test("technical runner failures do not create irrelevant input drafts", async () => {
  const callback = await readFile(new URL("../src/app/api/autopilot/runner-callback/route.ts", import.meta.url), "utf8");
  assert.match(callback, /hasActionableUserInput/);
  assert.match(callback, /body\.status === "needs_user_info" && !hasActionableUserInput\(body\) \? "failed"/);
});

test("autopilot stop and queue removal notify the current Chrome companion", async () => {
  const tracker = await readFile(new URL("../src/components/batch-progress-tracker.tsx", import.meta.url), "utf8");
  const removeButton = await readFile(new URL("../src/components/autopilot-queue-remove-button.tsx", import.meta.url), "utf8");
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const siteBridge = await readFile(new URL("../extension/site-bridge.js", import.meta.url), "utf8");

  assert.match(tracker, /CAREERPILOT_STOP_BATCH/);
  assert.match(tracker, /CAREERPILOT_REMOVE_JOB/);
  assert.doesNotMatch(tracker, /version 0\.4\.1/);
  assert.match(tracker, /usePathname/);
  assert.ok(tracker.includes('pathname === "/autopilot"'));
  assert.match(removeButton, /removeJobFromCompanionQueue\(jobId\)/);
  assert.match(background, /if \(message\?\.type === "STOP_BATCH"\)/);
  assert.match(background, /if \(message\?\.type === "REMOVE_JOB"\)/);
  assert.match(background, /let activeBatchController = null/);
  assert.match(background, /activeBatchController\?\.abort\(\)/);
  assert.match(background, /fetchWithTimeout\(jobsUrl\.toString\(\)/);
  assert.match(background, /sendResponse\(\{ ok: true, started: true, runId: payload\?\.runId \|\| null \}\)/);
  assert.doesNotMatch(background, /activeBatchPromise\.then\(\(result\) => sendResponse/);
  assert.match(background, /isStopRequested\(job\.__careerpilotRunId/);
  assert.match(siteBridge, /const EXTENSION_VERSION = "0\.5\.15"/);
});
