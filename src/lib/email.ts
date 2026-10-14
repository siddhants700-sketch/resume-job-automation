type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
};

export type EmailSendResult =
  | { status: "sent" }
  | { status: "skipped"; reason: string };

export async function sendTransactionalEmail({ to, subject, text, html, idempotencyKey }: TransactionalEmail): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    console.info("email.skipped", { to, subject, reason: "RESEND_API_KEY or EMAIL_FROM is not configured." });
    return { status: "skipped", reason: "Email provider not configured. Set RESEND_API_KEY and EMAIL_FROM on Vercel." };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
    },
    body: JSON.stringify({
      from,
      to,
      subject,
      text,
      html
    })
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`Email provider rejected the message. ${details}`.trim());
  }

  return { status: "sent" };
}
