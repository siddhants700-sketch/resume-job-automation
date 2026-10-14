import assert from "node:assert/strict";
import test from "node:test";
import { mergeDraftAnswers, extractBlockedQuestions, confirmedDraftAnswer, isApplicationComplete } from "../src/lib/draft-progress";

test("blank or structured answers cannot clear required questions; partial answers survive", () => {
  const result = mergeDraftAnswers({ prior: "saved" }, { salary: "  ", conflict: " No ", count: 0, consent: false, injected: "yes", bad: {} }, ["salary", "conflict", "count", "consent", "bad"]);
  assert.deepEqual(result.remaining, ["salary", "bad"]);
  assert.deepEqual(result.answers, { prior: "saved", conflict: "No", count: 0, consent: false });
  assert.equal(Object.hasOwn(result.answers, "injected"), false);
});

test("runner questions retain their labels and are deduplicated", () => {
  assert.deepEqual(extractBlockedQuestions({ unresolvedQuestions: [{ label: "Require sponsorship?" }, "Require sponsorship?", null] }), [{ field: "Require sponsorship?", prompt: "Require sponsorship?" }]);
  assert.deepEqual(extractBlockedQuestions({ blockers: ["Phone"] }), [{ field: "Phone", prompt: "Phone" }]);
});

test("confirmed answers require an exact normalized question and a valid portal option", () => {
  const answers = { "Conflict of interest?": "No", "Years of experience?": 0 };
  assert.equal(confirmedDraftAnswer(" conflict OF interest? ", ["Yes", "No"], answers), "No");
  assert.equal(confirmedDraftAnswer("Conflict of interest with another employer?", undefined, answers), null);
  assert.equal(confirmedDraftAnswer("Conflict of interest?", ["Agree", "Disagree"], answers), null);
  assert.equal(confirmedDraftAnswer("Conflict of interest?", ["Yes - conflict", "No - no conflict"], answers), "No - no conflict");
  assert.equal(confirmedDraftAnswer("Years of experience?", undefined, answers), "0");
});

test("either submitted record prevents restarting an application", () => {
  assert.equal(isApplicationComplete("submitted", "draft"), true);
  assert.equal(isApplicationComplete("failed", "applied"), true);
  assert.equal(isApplicationComplete("needs_user_info", "draft"), false);
});
