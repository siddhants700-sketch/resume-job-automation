import { sendTransactionalEmail, type EmailSendResult } from "@/lib/email";

type ApplicationReceiptInput = {
  to: string;
  userName: string;
  confirmationNumber: string;
  submittedAt: Date;
  method: string;
  job: {
    job_title: string;
    company_name: string;
    location?: string | null;
    source: string;
    job_url: string;
  };
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMethod(value: string) {
  return value.replace(/_/g, " ");
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  }).format(value);
}

export async function sendApplicationReceiptEmail(input: ApplicationReceiptInput): Promise<EmailSendResult> {
  const jobTitle = `${input.job.job_title} at ${input.job.company_name}`;
  const subject = `CareerPilot application receipt: ${jobTitle}`;
  const submittedAt = formatDate(input.submittedAt);
  const method = formatMethod(input.method);
  const location = input.job.location ? `\nLocation: ${input.job.location}` : "";

  const text = [
    `Hi ${input.userName},`,
    "",
    "CareerPilot recorded a submitted application from the automation runner.",
    "",
    `Job: ${jobTitle}`,
    `Source: ${input.job.source}`,
    `Method: ${method}`,
    `Submitted: ${submittedAt}`,
    `Confirmation number: ${input.confirmationNumber}`,
    location.trim(),
    `Job link: ${input.job.job_url}`,
    "",
    "Keep any separate confirmation email sent by LinkedIn or the employer portal as the official provider receipt."
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211f">
      <p>Hi ${escapeHtml(input.userName)},</p>
      <p><strong>CareerPilot recorded a submitted application from the automation runner.</strong></p>
      <table style="border-collapse:collapse;margin:16px 0;width:100%;max-width:640px">
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Job</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(jobTitle)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Source</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.job.source)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Method</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(method)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Submitted</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(submittedAt)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Confirmation</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.confirmationNumber)}</td></tr>
        ${
          input.job.location
            ? `<tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Location</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.job.location)}</td></tr>`
            : ""
        }
      </table>
      <p><a href="${escapeHtml(input.job.job_url)}">Open job link</a></p>
      <p style="color:#5c6b66">Keep any separate confirmation email sent by LinkedIn or the employer portal as the official provider receipt.</p>
    </div>
  `;

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
    html
  });
}

export async function sendApplicationStatusEmail(
  input: Omit<ApplicationReceiptInput, "confirmationNumber" | "submittedAt"> & {
    status: "failed" | "needs_user_info";
    message: string;
  }
): Promise<EmailSendResult> {
  const jobTitle = `${input.job.job_title} at ${input.job.company_name}`;
  const statusLabel = input.status === "needs_user_info" ? "needs your input" : "could not be completed";
  const subject = `CareerPilot update: ${jobTitle} ${statusLabel}`;
  const method = formatMethod(input.method);
  const location = input.job.location ? `\nLocation: ${input.job.location}` : "";

  const text = [
    `Hi ${input.userName},`,
    "",
    `CareerPilot worked on this job, but it ${statusLabel}.`,
    "",
    `Job: ${jobTitle}`,
    `Source: ${input.job.source}`,
    `Method: ${method}`,
    location.trim(),
    `Reason: ${input.message}`,
    `Job link: ${input.job.job_url}`,
    "",
    input.status === "needs_user_info"
      ? "Open CareerPilot Drafts to answer the missing question, then run the batch again."
      : "Open CareerPilot to review the job and decide whether to retry or apply manually."
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211f">
      <p>Hi ${escapeHtml(input.userName)},</p>
      <p><strong>CareerPilot worked on this job, but it ${escapeHtml(statusLabel)}.</strong></p>
      <table style="border-collapse:collapse;margin:16px 0;width:100%;max-width:640px">
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Job</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(jobTitle)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Source</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.job.source)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Method</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(method)}</td></tr>
        ${
          input.job.location
            ? `<tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Location</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.job.location)}</td></tr>`
            : ""
        }
        <tr><td style="padding:8px;border:1px solid #dfe7e3"><strong>Reason</strong></td><td style="padding:8px;border:1px solid #dfe7e3">${escapeHtml(input.message)}</td></tr>
      </table>
      <p><a href="${escapeHtml(input.job.job_url)}">Open job link</a></p>
      <p style="color:#5c6b66">${escapeHtml(input.status === "needs_user_info" ? "Open CareerPilot Drafts to answer the missing question, then run the batch again." : "Open CareerPilot to review the job and decide whether to retry or apply manually.")}</p>
    </div>
  `;

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
    html
  });
}
