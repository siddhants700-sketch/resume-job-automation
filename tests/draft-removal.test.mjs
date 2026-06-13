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
