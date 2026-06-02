import { randomInt } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendTransactionalEmail, type EmailSendResult } from "@/lib/email";
import { hashPassword, verifyPassword } from "@/lib/password";

const otpTtlMinutes = 10;
const maxOtpAttempts = 5;

type VerificationUser = {
  id: string;
  email: string;
  full_name: string;
};

function debugCodesEnabled() {
  return process.env.EMAIL_DEBUG_CODES === "true";
}

function makeCode() {
  return String(randomInt(100000, 1000000));
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function verificationEmail({ fullName, email, code }: { fullName: string; email: string; code: string }) {
  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const text = [
    `Hi ${fullName},`,
    "",
    `Your CareerPilot verification code is ${code}. It expires in ${otpTtlMinutes} minutes.`,
    "",
    `Account email: ${email}`,
    "For security, CareerPilot never sends passwords by email. Use the password you created to sign in after verification."
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#121b1a;line-height:1.5">
      <p>Hi ${safeName},</p>
      <p>Your CareerPilot verification code is:</p>
      <p style="font-size:28px;font-weight:700;letter-spacing:0.2em">${code}</p>
      <p>This code expires in ${otpTtlMinutes} minutes.</p>
      <p><strong>Account email:</strong> ${safeEmail}</p>
      <p>For security, CareerPilot never sends passwords by email. Use the password you created to sign in after verification.</p>
    </div>
  `;

  return { text, html };
}

export async function issueEmailVerificationOtp(user: VerificationUser): Promise<EmailSendResult & { debugCode?: string }> {
  const code = makeCode();
  const expiresAt = new Date(Date.now() + otpTtlMinutes * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      email_otp_hash: await hashPassword(code),
      email_otp_expires_at: expiresAt,
      email_otp_sent_at: new Date(),
      email_otp_attempts: 0
    }
  });

  const email = verificationEmail({ fullName: user.full_name, email: user.email, code });
  const result = await sendTransactionalEmail({
    to: user.email,
    subject: "Your CareerPilot verification code",
    ...email
  });

  return debugCodesEnabled() ? { ...result, debugCode: code } : result;
}

export async function verifyEmailOtp(email: string, code: string, options: { allowAlreadyVerified?: boolean } = {}) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !user.is_active) return { ok: false, error: "Invalid verification code." };
  if (user.email_verified_at && options.allowAlreadyVerified !== false) return { ok: true, user };
  if (!user.email_otp_hash || !user.email_otp_expires_at) return { ok: false, error: "Request a new verification code." };
  if (user.email_otp_attempts >= maxOtpAttempts) return { ok: false, error: "Too many attempts. Request a new verification code." };
  if (user.email_otp_expires_at.getTime() < Date.now()) return { ok: false, error: "Verification code expired." };

  const valid = await verifyPassword(code, user.email_otp_hash);
  if (!valid) {
    await prisma.user.update({
      where: { id: user.id },
      data: { email_otp_attempts: { increment: 1 } }
    });
    return { ok: false, error: "Invalid verification code." };
  }

  const verifiedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      email_verified_at: new Date(),
      email_otp_hash: null,
      email_otp_expires_at: null,
      email_otp_sent_at: null,
      email_otp_attempts: 0
    }
  });

  return { ok: true, user: verifiedUser };
}
