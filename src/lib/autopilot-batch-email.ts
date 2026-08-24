import { sendTransactionalEmail, type EmailSendResult } from "@/lib/email";

type BatchEmailInput = {
  to: string;
  userName: string;
  jobs: {
    title: string;
    company: string;
    fallbackAnswers: { field: string; value: string }[];
  }[];
  runnerStatus: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function fieldLabel(field: string) {
  return field.replace(/_/g, " ");
}

export async function sendAutopilotBatchEmail(input: BatchEmailInput): Promise<EmailSendResult> {
  const guessed = input.jobs.flatMap((job) => job.fallbackAnswers.map((answer) => ({ ...answer, job })));
  const jobLines = input.jobs.map((job) => `- ${job.title} at ${job.company}`);
  const guessLines = guessed.length
    ? guessed.map((answer) => `- ${answer.job.title} at ${answer.job.company}: ${fieldLabel(answer.field)} = ${answer.value}`)
    : ["- No best-guess answers were needed for this batch."];

  const text = [
    `Hi ${input.userName},`,
    "",
    "CareerPilot received your batch approval and prepared the selected jobs for application automation.",
    "",
    "Jobs in this batch:",
    ...jobLines,
    "",
    "Best-guess answers CareerPilot filled:",
    ...guessLines,
    "",
    `Automation status: ${input.runnerStatus}`,
    "",
    "CareerPilot will ask AI to answer application questions first, use fallback only when AI cannot answer, and pause for login, OTP, CAPTCHA, legal consent that requires fresh approval, or missing identity/contact information."
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211f">
      <p>Hi ${escapeHtml(input.userName)},</p>
      <p><strong>CareerPilot received your batch approval and prepared the selected jobs for application automation.</strong></p>
      <h3>Jobs in this batch</h3>
      <ul>${input.jobs.map((job) => `<li>${escapeHtml(job.title)} at ${escapeHtml(job.company)}</li>`).join("")}</ul>
      <h3>Best-guess answers CareerPilot filled</h3>
      <ul>${
        guessed.length
          ? guessed.map((answer) => `<li>${escapeHtml(answer.job.title)} at ${escapeHtml(answer.job.company)}: ${escapeHtml(fieldLabel(answer.field))} = ${escapeHtml(answer.value)}</li>`).join("")
          : "<li>No best-guess answers were needed for this batch.</li>"
      }</ul>
      <p><strong>Automation status:</strong> ${escapeHtml(input.runnerStatus)}</p>
      <p style="color:#5c6b66">CareerPilot asks AI to answer application questions first, uses fallback only when AI cannot answer, and pauses for login, OTP, CAPTCHA, legal consent that requires fresh approval, or missing identity/contact information.</p>
    </div>
  `;

  return sendTransactionalEmail({
    to: input.to,
    subject: `CareerPilot batch approved: ${input.jobs.length} job${input.jobs.length === 1 ? "" : "s"}`,
    text,
    html
  });
}
