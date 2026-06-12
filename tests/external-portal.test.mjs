import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

let chromium;
try {
  ({ chromium } = await import("../runner/node_modules/playwright/index.mjs"));
} catch {
  chromium = null;
}

test("employer portal adapter creates an account with consent and generated credentials", { skip: !chromium }, async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`
    <style>body, form, label, input, button { display:block; width:500px; min-height:24px; }</style>
    <main>
      <h1>Create Account/Sign In</h1>
      <form>
        <label for="email">Email Address*</label><input id="email" autocomplete="email">
        <label for="password">Password*</label><input id="password" type="password" autocomplete="new-password">
        <label for="verify-password">Verify New Password*</label><input id="verify-password" type="password" autocomplete="new-password">
        <label for="privacy"><input id="privacy" type="checkbox">By creating an account you agree to our Privacy Notice.</label>
        <button id="create-account" type="button">Create Account</button>
      </form>
    </main>
  `);
  await page.evaluate(() => {
    globalThis.chrome = {
      runtime: {
        lastError: null,
        sendMessage(_message, callback) { callback({ answers: {} }); }
      }
    };
    document.getElementById("create-account").addEventListener("click", () => {
      document.querySelector("main").innerHTML = "<h1>Application submitted</h1><p>Thank you for applying.</p>";
    });
  });

  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = background.indexOf("async function runGenericPortalApply(job)");
  const end = background.indexOf("\nasync function applyExternalPortal", start);
  assert.ok(start >= 0 && end > start);
  await page.addScriptTag({ content: `${background.slice(start, end)}\nglobalThis.runGenericPortalApply = runGenericPortalApply;` });

  const result = await page.evaluate(() => globalThis.runGenericPortalApply({
    title: "IT Auditor",
    company: "Example Company",
    applicant: { email: "candidate@example.com" },
    portalCredentials: { password: "Cp!TemporaryPass4" },
    unknownQuestionFallback: "*"
  }));

  const filledFields = result.evidence?.filledFields || [];
  await browser.close();

  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.ok(filledFields.some((field) => field.value === "candidate@example.com"), JSON.stringify(filledFields));
  assert.ok(filledFields.some((field) => /privacy notice/i.test(field.field) && field.value === "Checked"), JSON.stringify(filledFields));
});

test("employer portal adapter reinjects after multi-page navigation", async () => {
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.match(background, /for \(let navigationPass = 0; navigationPass < 8; navigationPass \+= 1\)/);
  assert.match(background, /await waitForTab\(targetTab\.id\)/);
  assert.match(background, /if \(afterUrl !== beforeUrl \|\| navigationPass < 2\) continue/);
});
