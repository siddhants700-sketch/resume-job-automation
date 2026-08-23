import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyLinkedInApply,
  extractLinkedInJobId,
  isLinkedInJobUrl,
  methodFromExternalApplyUrl
} from "../src/lib/linkedin-apply.mjs";

test("extracts job ids from LinkedIn job urls", () => {
  assert.equal(extractLinkedInJobId("https://www.linkedin.com/jobs/view/senior-it-auditor-at-acme-4067892345?refId=abc"), "4067892345");
  assert.equal(extractLinkedInJobId("https://sg.linkedin.com/jobs/view/4067892345"), "4067892345");
  assert.equal(extractLinkedInJobId("https://www.linkedin.com/jobs/search/?currentJobId=3987654321&keywords=auditor"), "3987654321");
  assert.equal(extractLinkedInJobId("https://boards.greenhouse.io/acme/jobs/123456"), "");
  assert.equal(extractLinkedInJobId(""), "");
});

test("detects LinkedIn job urls", () => {
  assert.equal(isLinkedInJobUrl("https://www.linkedin.com/jobs/view/engineer-at-acme-4067892345"), true);
  assert.equal(isLinkedInJobUrl("https://sg.linkedin.com/jobs/view/4067892345?position=1"), true);
  assert.equal(isLinkedInJobUrl("https://www.linkedin.com/company/acme"), false);
  assert.equal(isLinkedInJobUrl("https://jobs.lever.co/acme/123"), false);
});

test("classifies offsite apply postings as external with the employer url", () => {
  const html = `<section><code id="applyUrl" style="display: none"><!--"https:\\/\\/jobs.lever.co\\/acme\\/123?lever-origin=applied"--></code></section>`;
  assert.deepEqual(classifyLinkedInApply(html), { kind: "external", applyUrl: "https://jobs.lever.co/acme/123?lever-origin=applied" });
});

test("unwraps LinkedIn redirect apply urls", () => {
  const target = "https://acme.wd1.myworkdayjobs.com/en-US/acme/job/987";
  const html = `<code id="applyUrl"><!--"https://www.linkedin.com/jobs/view/externalApply/123?url=${encodeURIComponent(target)}"--></code>`;
  assert.deepEqual(classifyLinkedInApply(html), { kind: "external", applyUrl: target });
});

test("classifies direct apply postings as easy apply", () => {
  assert.deepEqual(classifyLinkedInApply('<script type="application/ld+json">{"directApply":true}</script>'), {
    kind: "easy_apply",
    applyUrl: ""
  });
  assert.deepEqual(classifyLinkedInApply('{"directApply": false}'), { kind: "external", applyUrl: "" });
});

test("falls back to offsite and onsite markers", () => {
  assert.equal(classifyLinkedInApply("<div data-tracking='offsite-apply'></div>").kind, "external");
  assert.equal(classifyLinkedInApply("<a href='/jobs/view/123/apply/?openSDUIApplyFlow=true'>Apply</a>").kind, "easy_apply");
  assert.equal(classifyLinkedInApply("<div class='onsite-apply'></div>").kind, "unknown");
  assert.equal(classifyLinkedInApply("").kind, "unknown");
  assert.equal(classifyLinkedInApply("<div>plain job page</div>").kind, "unknown");
});

test("maps external apply urls to application methods", () => {
  assert.equal(methodFromExternalApplyUrl("https://acme.wd1.myworkdayjobs.com/job/1"), "workday");
  assert.equal(methodFromExternalApplyUrl("https://boards.greenhouse.io/acme/jobs/1"), "greenhouse");
  assert.equal(methodFromExternalApplyUrl("https://jobs.lever.co/acme/1"), "lever");
  assert.equal(methodFromExternalApplyUrl("https://careers.acme.com/jobs/1"), "company_portal");
});
