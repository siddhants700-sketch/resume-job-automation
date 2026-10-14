import assert from "node:assert/strict";
import test from "node:test";
import { batchLimit, classifiedMethod, methodAllowed, selectBatchItems } from "../src/lib/autopilot-policy";

const rules = { maxJobsPerRun: 2, allowEasyApply: true, allowGreenhouseLever: false, allowCompanyPortals: false, allowWorkday: false };

test("disabled types cannot enter a batch or consume its limit", () => {
  const items = [{ id: "w", method: "workday" }, { id: "a", method: "easy_apply" }, { id: "b", method: "easy_apply", blockers: ["missing phone"] }, { id: "c", method: "easy_apply" }, { id: "d", method: "easy_apply" }];
  assert.deepEqual(selectBatchItems(items, rules).map((x) => x.id), ["a", "c"]);
  assert.deepEqual(selectBatchItems(items, rules, ["d"]).map((x) => x.id), ["d"]);
  assert.deepEqual(selectBatchItems(items, { ...rules, allowEasyApply: false }), []);
});

test("each type toggle controls only its classification", () => {
  for (const [key, methods] of [["allowEasyApply", ["easy_apply"]], ["allowCompanyPortals", ["company_portal", "manual"]], ["allowGreenhouseLever", ["greenhouse", "lever"]], ["allowWorkday", ["workday"]]] as const) {
    const off = { ...rules, allowEasyApply: false };
    for (const method of methods) {
      assert.equal(methodAllowed(method, off), false);
      assert.equal(methodAllowed(method, { ...off, [key]: true }), true);
    }
  }
});

test("batch limits handle invalid input and cap oversized requests", () => {
  assert.equal(batchLimit("garbage"), 25);
  assert.equal(batchLimit(-3), 25);
  assert.equal(batchLimit(null, 7), 7);
  assert.equal(batchLimit(1000), 50);
  assert.equal(batchLimit(2.9), 2);
});

test("known external portals override generic company-page classification", () => {
  assert.equal(classifiedMethod("company_portal", "https://company.wd3.myworkdayjobs.com/job/1"), "workday");
  assert.equal(classifiedMethod("company_portal", "https://boards.greenhouse.io/acme/jobs/1"), "greenhouse");
  assert.equal(classifiedMethod("company_portal", "https://jobs.lever.co/acme/1"), "lever");
  assert.equal(classifiedMethod("company_portal", "https://greenhouse.io.example.org/1"), "company_portal");
});
