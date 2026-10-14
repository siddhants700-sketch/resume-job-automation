import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "../runner/node_modules/playwright/index.mjs";

async function portalPage(t, body) {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>label, input, button { display:block; margin:10px; min-height:24px; }</style><main>${body}</main>`);
  await page.evaluate(() => {
    globalThis.chrome = { runtime: { lastError: null, sendMessage(_message, callback) { callback({ answers: {} }); } } };
  });
  const source = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  const start = source.indexOf("async function runGenericPortalApply(job)");
  const end = source.indexOf("\nasync function applyExternalPortal", start);
  await page.addScriptTag({ content: source.slice(start, end) + "\nglobalThis.runGenericPortalApply = runGenericPortalApply;" });
  return page;
}

const job = { title: "IT Auditor", applicant: { fullName: "Test Candidate", email: "candidate@example.com" }, resume: { pdfBase64: Buffer.from("%PDF-1.4 test").toString("base64"), fileName: "tailored.pdf" } };

test("portal waits for asynchronous upload and confirmation without duplicate submits", async (t) => {
  const page = await portalPage(t, `<h1>Apply for IT Auditor</h1><p>Thank you for your interest in our company.</p><label for="resume">Resume</label><input id="resume" type="file"><p id="progress"></p><button id="submit">Submit application</button>`);
  await page.evaluate(() => {
    globalThis.submits = 0; globalThis.uploads = 0; globalThis.uploadComplete = false;
    document.getElementById("resume").addEventListener("change", () => {
      globalThis.uploads++;
      document.getElementById("progress").textContent = "Uploading resume";
      setTimeout(() => { globalThis.uploadComplete = true; document.getElementById("progress").textContent = "tailored.pdf uploaded"; }, 2500);
    });
    document.getElementById("submit").addEventListener("click", () => {
      globalThis.submits++;
      globalThis.uploadReadyAtSubmit = globalThis.uploadComplete;
      document.querySelector("main").innerHTML = "<h1>Processing application</h1>";
      setTimeout(() => { document.querySelector("main").innerHTML = "<h1>Application submitted</h1>"; }, 4500);
    });
  });
  const result = await page.evaluate((job) => globalThis.runGenericPortalApply(job), job);
  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(await page.evaluate(() => [globalThis.submits, globalThis.uploads, globalThis.uploadReadyAtSubmit]), [1, 1, true]);
});

test("portal upload rejection pauses before submission", async (t) => {
  const page = await portalPage(t, `<h1>Apply for IT Auditor</h1><label for="resume">Resume</label><input id="resume" type="file"><button id="submit">Submit application</button>`);
  await page.evaluate(() => {
    globalThis.submits = 0;
    document.getElementById("submit").addEventListener("click", () => globalThis.submits++);
    document.getElementById("resume").addEventListener("change", () => {
      setTimeout(() => document.body.insertAdjacentHTML("beforeend", '<div role="alert">Resume file upload failed</div>'), 500);
    });
  });
  const result = await page.evaluate((job) => globalThis.runGenericPortalApply(job), job);
  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(result.evidence.reason, "resume_upload_not_verified");
  assert.equal(await page.evaluate(() => globalThis.submits), 0);
});

test("LinkedIn upload is idempotent and waits for processing", async (t) => {
  const browser = await chromium.launch({ headless: true }); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div role="dialog" class="artdeco-modal"><h2>Apply to Example</h2><label for="resume">Resume</label><input id="resume" type="file"><p id="progress"></p><button>Next</button></div>`);
  await page.evaluate(() => {
    globalThis.chrome = { runtime: { onMessage: { addListener() {} } } };
    globalThis.uploads = 0;
    document.getElementById("resume").addEventListener("change", () => {
      globalThis.uploads++; document.getElementById("progress").textContent = "Uploading resume";
      setTimeout(() => { document.getElementById("progress").textContent = "tailored.pdf uploaded"; }, 2500);
    });
  });
  await page.addScriptTag({ content: (await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8")).replace(/\}\)\(\);\s*$/, "globalThis.attachResume = attachResume;})();") });
  const result = await page.evaluate(async (job) => [await attachResume(job), document.getElementById("progress").textContent, await attachResume(job), globalThis.uploads], job);
  assert.deepEqual(result, [true, "tailored.pdf uploaded", true, 1]);
});

test("remote runner waits for upload processing and verifies delayed application receipt", async (t) => {
  const { runPortalAdapter } = await import("../runner/adapters.mjs");
  const browser = await chromium.launch({ headless: true }); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<main><h1>Candidate application</h1><p>Thank you for your interest.</p><label for="resume">Resume</label><input id="resume" type="file"><p id="progress"></p><button id="submit">Submit application</button></main>`);
  await page.evaluate(() => {
    globalThis.submits = 0; globalThis.uploadComplete = false;
    document.getElementById("resume").addEventListener("change", () => {
      document.getElementById("progress").textContent = "Uploading resume";
      setTimeout(() => { globalThis.uploadComplete = true; document.getElementById("progress").textContent = "Upload complete"; }, 2500);
    });
    document.getElementById("submit").addEventListener("click", () => {
      globalThis.submits++; globalThis.readyAtSubmit = globalThis.uploadComplete;
      document.querySelector("main").innerHTML = "<h1>Processing</h1>";
      setTimeout(() => { document.querySelector("main").innerHTML = "<h1>Application received</h1>"; }, 4500);
    });
  });
  const result = await runPortalAdapter(page, job, "greenhouse");
  assert.equal(result.status, "submitted", JSON.stringify(result));
  assert.deepEqual(await page.evaluate(() => [globalThis.submits, globalThis.readyAtSubmit]), [1, true]);
});

test("unknown conflict declarations pause once with required fields grouped", async (t) => {
  const page = await portalPage(t, `<h1>Apply for IT Auditor</h1><fieldset><legend>Do you or your relatives have any conflict of interests with Bitdeer?</legend><label><input type="radio" name="conflict" required value="Yes">Yes</label><label><input type="radio" name="conflict" required value="No">No</label></fieldset><button id="submit">Submit application</button>`);
  await page.evaluate(() => {
    globalThis.submits = 0;
    document.getElementById("submit").addEventListener("click", () => globalThis.submits++);
    globalThis.chrome.runtime.sendMessage = (_message, callback) => callback({ answers: { q0: "Yes" } });
  });
  const result = await page.evaluate((job) => globalThis.runGenericPortalApply(job), job);
  assert.equal(result.status, "needs_user_info", JSON.stringify(result));
  assert.equal(await page.locator("input:checked").count(), 0);
  assert.equal(await page.evaluate(() => globalThis.submits), 0);
});

test("LinkedIn sponsorship choices require explicit evidence even if AI guesses Yes", async (t) => {
  const browser = await chromium.launch({ headless: true }); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<main>Application</main>');
  await page.evaluate(() => { globalThis.chrome = { runtime: { onMessage: { addListener() {} }, sendMessage(_message, callback) { callback({ answers: { visa: "Yes" } }); } } }; });
  const source = await readFile(new URL("../extension/linkedin-bridge.js", import.meta.url), "utf8");
  await page.addScriptTag({ content: source.replace(/\}\)\(\);\s*$/, "globalThis.resolveAnswers = requestAiAnswers;})();") });
  const question = { id: "visa", label: "Will you require visa sponsorship?", type: "radio", options: ["Yes", "No"] };
  assert.deepEqual(await page.evaluate(async ({job, question}) => resolveAnswers(job, [question]), {job, question}), {});
  assert.deepEqual(await page.evaluate(async ({job, question}) => resolveAnswers(job, [question]), {job: {...job, applicant: {...job.applicant, visaStatus: "I require employer sponsorship"}}, question}), {visa: "Yes"});
});


test("explicit job-scoped conflict answer is used while AI-only guesses remain blocked", async (t) => {
  const page = await portalPage(t, `<h1>Application</h1><fieldset><legend>Do you have a conflict of interest?</legend><label><input type="radio" name="conflict" required value="Yes">Yes</label><label><input type="radio" name="conflict" required value="No">No</label></fieldset><button id="submit">Submit application</button>`);
  await page.evaluate(() => {
    globalThis.chrome.runtime.sendMessage = (message, callback) => {
      const question = message.payload.questions.find((q) => /conflict/i.test(q.label) && !q.id.startsWith("__"));
      callback(question ? { answers: { [question.id]: "No" }, confirmedAnswers: { [question.label]: "No" } } : { answers: {} });
    };
    document.getElementById("submit").onclick = () => {
      if (document.querySelector('input[value="No"]').checked) document.querySelector("main").innerHTML = '<h1>Application submitted</h1>';
    };
  });
  const result = await page.evaluate((job) => globalThis.runGenericPortalApply(job), job);
  assert.equal(result.status, "submitted", JSON.stringify(result));
});
