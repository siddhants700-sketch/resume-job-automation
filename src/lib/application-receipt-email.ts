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
    "CareerPilot recorded your permitted external application submission.",
    "",
    `Job: ${jobTitle}`,
    `Source: ${input.job.source}`,
    `Method: ${method}`,
    `Submitted: ${submittedAt}`,
    `Confirmation number: ${input.confirmationNumber}`,
    location.trim(),
    `Job link: ${input.job.job_url}`,
    "",
    "Important: this is CareerPilot's receipt that you permitted and confirmed the application was submitted on the external portal. If LinkedIn or the employer portal sends a separate confirmation email, keep that email too."
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#17211f">
      <p>Hi ${escapeHtml(input.userName)},</p>
      <p><strong>CareerPilot recorded your permitted external application submission.</strong></p>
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
      <p style="color:#5c6b66">Important: this is CareerPilot's receipt that you permitted and confirmed the application was submitted on the external portal. If LinkedIn or the employer portal sends a separate confirmation email, keep that email too.</p>
    </div>
  `;

  return sendTransactionalEmail({
    to: input.to,
    subject,
    text,
    html
  });
}
