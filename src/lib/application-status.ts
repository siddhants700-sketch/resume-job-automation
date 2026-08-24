const statusLabels: Record<string, string> = {
  found: "Found",
  selected: "Selected",
  resume_generated: "Resume ready",
  draft: "Needs review",
  ready_for_review: "Ready",
  applied: "Applied",
  submitted: "Applied",
  failed: "Unable to apply",
  rejected: "Rejected",
  saved: "Saved",
  interview: "Interview",
  needs_user_info: "Needs your input",
  pending_user_input: "Needs your input",
  completed: "Completed",
  abandoned: "Closed",
  easy_apply: "Easy Apply",
  workday: "Company Portal",
  greenhouse: "Company Portal",
  lever: "Company Portal",
  company_portal: "Company Portal",
  manual: "Company Portal"
};

const fieldLabels: Record<string, string> = {
  login_handoff: "Sign in on the job site",
  application_review: "Application needs review",
  runner_exception: "Application needs review",
  first_name: "First name",
  last_name: "Last name",
  work_authorization: "Work authorization",
  visa_sponsorship: "Visa sponsorship",
  current_title: "Current title",
  total_experience: "Total experience"
};

export const JOB_REQUISITION_CLOSED_TEXT = "Job Requisition Closed";

export function friendlyStatusLabel(value?: string | null) {
  if (!value) return "Unknown";
  return statusLabels[value] ?? value.replace(/_/g, " ");
}

export function friendlyFieldLabel(value: string) {
  return fieldLabels[value] ?? value.replace(/_/g, " ");
}

export function isJobRequisitionClosedSignal(value?: string | null) {
  const message = String(value || "").replace(/\s+/g, " ").trim();
  if (!message) return false;
  return /^applications_closed$/i.test(message)
    || /^job requisition closed$/i.test(message)
    || /\bjob requisition\s+(is\s+)?(closed|no longer available)\b/i.test(message)
    || /\b(no longer accepting applications|not accepting applications|applications (are )?closed)\b/i.test(message)
    || /\b(posting|job|position|role)\s+(has\s+)?(expired|closed|been filled|is no longer available|is not available)\b/i.test(message)
    || /\b(this|the)\s+(job|position|posting|vacancy|role)\s+(has\s+)?(expired|closed|been filled)\b/i.test(message);
}

export function friendlyRunnerMessage(value?: string | null) {
  const message = String(value || "").replace(/\s+/g, " ").trim();
  if (!message) return "CareerPilot could not finish this application.";
  if (isJobRequisitionClosedSignal(message)) return JOB_REQUISITION_CLOSED_TEXT;
  if (/^captcha_required$/i.test(message)) return "The job site is showing a CAPTCHA. Complete it in the opened tab, then retry the job.";
  if (/^portal_security_gate$/i.test(message)) return "The job site is showing a security check. Complete it in the opened tab, then retry the job.";
  if (/^portal_verification_required$|^portal_account_verification$/i.test(message)) {
    return "The job site is asking for a verification code. Complete it in the opened tab, then retry the job.";
  }
  if (/^sso_required$|^portal_identity_gate$/i.test(message)) {
    return "The job site requires an identity or SSO sign-in before CareerPilot can continue.";
  }
  if (/^portal_ai_review_needed$/i.test(message)) return "CareerPilot needs your review before it can continue this employer portal form.";
  if (/^portal_page_connection_lost$/i.test(message)) return "CareerPilot lost connection to the employer portal before it could finish.";
  if (/^page_did_not_change$/i.test(message)) return "CareerPilot clicked the next step, but the page did not move forward.";
  if (/^submit_step_not_found$/i.test(message)) return "CareerPilot opened the employer portal but could not reach the final submit step.";
  if (/no visible submit button|no apply control|no generated resume|resume upload field/i.test(message)) return message;
  if (/runner_exception/i.test(message)) return "CareerPilot needs you to review this application before retrying.";
  if (/RUNNER_SUBMIT_APPLICATIONS=false/i.test(message)) return "CareerPilot filled the form, but final submit is turned off in runner settings.";
  if (/could not verify|confirmation.*not visible|could not confirm/i.test(message)) return "CareerPilot could not confirm that the job site accepted the application.";
  if (/lost track.*application form|could not find.*open.*easy apply form/i.test(message)) {
    return "CareerPilot lost track of the open LinkedIn application form while moving to the next step.";
  }
  if (/could not find.*easy apply/i.test(message)) return "CareerPilot could not find an Apply button for this job.";
  if (/employer portal did not finish opening/i.test(message)) return "CareerPilot opened the job page but could not continue the application form.";
  if (/blocked extension form assistance|Chrome did not allow/i.test(message)) return "Chrome did not allow CareerPilot to fill this employer page.";
  if (/validation errors/i.test(message)) return "The job site showed missing or invalid fields after CareerPilot tried to submit.";
  if (/required field/i.test(message)) return message.replace("CareerPilot filled what it could, but", "The job site still has");
  if (/sign-in|sign in|login|verification|captcha|otp/i.test(message)) return message;
  return message.replace(/^Runner reported\s+/i, "");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function lastRunnerNote(notes?: string | null) {
  if (!notes) return "";
  const last = notes.split("\n").map((line) => line.trim()).filter(Boolean).pop() ?? "";
  return last.replace(/^\[Runner [^\]]+\]\s*/, "");
}

export function applicationIssueReason(input: { message?: string | null; notes?: string | null; snapshot?: unknown }) {
  const snapshot = asRecord(input.snapshot);
  const evidence = asRecord(snapshot?.evidence);
  const handoff = asRecord(evidence?.handoff);
  const candidates = [
    input.message,
    typeof handoff?.reason === "string" ? handoff.reason : "",
    typeof evidence?.reason === "string" ? evidence.reason : "",
    typeof evidence?.textSnippet === "string" ? evidence.textSnippet : "",
    lastRunnerNote(input.notes)
  ];
  if (candidates.some((candidate) => isJobRequisitionClosedSignal(candidate))) return JOB_REQUISITION_CLOSED_TEXT;
  return friendlyRunnerMessage(candidates.find((candidate) => String(candidate || "").trim()) ?? "");
}
