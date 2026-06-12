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

export function friendlyStatusLabel(value?: string | null) {
  if (!value) return "Unknown";
  return statusLabels[value] ?? value.replace(/_/g, " ");
}

export function friendlyFieldLabel(value: string) {
  return fieldLabels[value] ?? value.replace(/_/g, " ");
}

export function friendlyRunnerMessage(value?: string | null) {
  const message = String(value || "").replace(/\s+/g, " ").trim();
  if (!message) return "CareerPilot could not finish this application.";
  if (/^applications_closed$/i.test(message)) return "This employer is no longer accepting applications for this job.";
  if (/no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled/i.test(message)) {
    return "This employer is no longer accepting applications for this job.";
  }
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
  return friendlyRunnerMessage(candidates.find((candidate) => String(candidate || "").trim()) ?? "");
}
