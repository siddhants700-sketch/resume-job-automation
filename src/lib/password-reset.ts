import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendTransactionalEmail, type EmailSendResult } from "@/lib/email";
import { hashPassword, verifyPassword } from "@/lib/password";

const resetTtlMinutes = 30;
const maxResetAttempts = 5;

type ResetUser = {
  id: string;
  email: string;
  full_name: string;
};

function debugLinksEnabled() {
  return process.env.EMAIL_DEBUG_CODES === "true";
}

function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function makeResetUrl(email: string, token: string) {
  const url = new URL("/reset-password", appUrl());
  url.searchParams.set("email", email);
  url.searchParams.set("token", token);
  return url.toString();
}

function resetEmail({ fullName, email, resetUrl }: { fullName: string; email: string; resetUrl: string }) {
  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const safeResetUrl = escapeHtml(resetUrl);
  const text = [
    `Hi ${fullName},`,
    "",
    `Use this link to reset your CareerPilot password. It expires in ${resetTtlMinutes} minutes:`,
    resetUrl,
    "",
    `Account email: ${email}`,
    "For security, CareerPilot never sends passwords by email."
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#121b1a;line-height:1.5">
      <p>Hi ${safeName},</p>
      <p>Use this link to reset your CareerPilot password. It expires in ${resetTtlMinutes} minutes.</p>
      <p><a href="${safeResetUrl}" style="display:inline-block;border-radius:8px;background:#121b1a;color:white;padding:12px 16px;text-decoration:none;font-weight:700">Reset password</a></p>
      <p><strong>Account email:</strong> ${safeEmail}</p>
      <p>For security, CareerPilot never sends passwords by email.</p>
    </div>
  `;

  return { text, html };
}

export async function issuePasswordReset(user: ResetUser): Promise<EmailSendResult & { debugResetUrl?: string }> {
  const token = randomBytes(32).toString("base64url");
  const resetUrl = makeResetUrl(user.email, token);
  const expiresAt = new Date(Date.now() + resetTtlMinutes * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password_reset_hash: await hashPassword(token),
      password_reset_expires_at: expiresAt,
      password_reset_sent_at: new Date(),
      password_reset_attempts: 0
    }
  });

  const email = resetEmail({ fullName: user.full_name, email: user.email, resetUrl });
  const result = await sendTransactionalEmail({
    to: user.email,
    subject: "Reset your CareerPilot password",
    ...email
  });

  return debugLinksEnabled() ? { ...result, debugResetUrl: resetUrl } : result;
}

export async function completePasswordReset({ email, token, password }: { email: string; token: string; password: string }) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !user.is_active) return { ok: false, error: "Reset link is invalid or expired." };
  if (!user.password_reset_hash || !user.password_reset_expires_at) return { ok: false, error: "Reset link is invalid or expired." };
  if (user.password_reset_attempts >= maxResetAttempts) return { ok: false, error: "Too many attempts. Request a new reset link." };
  if (user.password_reset_expires_at.getTime() < Date.now()) return { ok: false, error: "Reset link is invalid or expired." };

  const valid = await verifyPassword(token, user.password_reset_hash);
  if (!valid) {
    await prisma.user.update({
      where: { id: user.id },
      data: { password_reset_attempts: { increment: 1 } }
    });
    return { ok: false, error: "Reset link is invalid or expired." };
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      password_hash: await hashPassword(password),
      email_verified_at: new Date(),
      password_reset_hash: null,
      password_reset_expires_at: null,
      password_reset_sent_at: null,
      password_reset_attempts: 0
    }
  });

  return { ok: true, user: updatedUser };
}
