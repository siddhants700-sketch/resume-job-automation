import assert from "node:assert/strict";
import test from "node:test";
import { applicationIssueReason, friendlyRunnerMessage, JOB_REQUISITION_CLOSED_TEXT } from "../src/lib/application-status";

test("closed source-job signals use the requisition closed label", () => {
  assert.equal(friendlyRunnerMessage("applications_closed"), JOB_REQUISITION_CLOSED_TEXT);
  assert.equal(friendlyRunnerMessage("This employer is no longer accepting applications for this job."), JOB_REQUISITION_CLOSED_TEXT);
});

test("closed source evidence wins over internal runner reason codes", () => {
  const reason = applicationIssueReason({
    notes: "[Runner 2026-08-23T00:00:00.000Z] portal_page_connection_lost",
    snapshot: {
      evidence: {
        reason: "portal_page_connection_lost",
        textSnippet: "This job posting has expired and is no longer accepting applications."
      }
    }
  });

  assert.equal(reason, JOB_REQUISITION_CLOSED_TEXT);
});

test("internal runner reason codes are not shown raw", () => {
  assert.equal(
    friendlyRunnerMessage("portal_page_connection_lost"),
    "CareerPilot lost connection to the employer portal before it could finish."
  );
  assert.equal(
    friendlyRunnerMessage("page_did_not_change"),
    "CareerPilot clicked the next step, but the page did not move forward."
  );
  assert.equal(
    friendlyRunnerMessage("captcha_required"),
    "The job site is showing a CAPTCHA. Complete it in the opened tab, then retry the job."
  );
  assert.equal(
    friendlyRunnerMessage("portal_ai_review_needed"),
    "CareerPilot needs your review before it can continue this employer portal form."
  );
  assert.equal(
    friendlyRunnerMessage("submit_step_not_found"),
    "CareerPilot opened the employer portal but could not reach the final submit step."
  );
});
