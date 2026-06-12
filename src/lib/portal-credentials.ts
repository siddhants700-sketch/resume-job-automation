import { randomBytes } from "node:crypto";
import { sendTransactionalEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

export type PortalCredentials = {
  email: string;
  password: string;
  createdAt: string;
  emailedAt: string | null;
};

type StoredPortalCredentials = {
  password?: unknown;
  createdAt?: unknown;
  emailedAt?: unknown;
};

export function generatePortalPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(14);
  const body = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  return `Cp!${body}4`;
}

function reusableAnswersRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}

function storedCredentials(reusable: Record<string, unknown>): StoredPortalCredentials {
  const stored = reusable.portalCredentials;
  return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as StoredPortalCredentials) : {};
}

async function sendPortalCredentialsEmail(input: { to: string; userName: string; password: string }) {
  const intro = `CareerPilot prepared a temporary job-portal password for employer sites that require account creation before an application can be submitted.`;
  return sendTransactionalEmail({
    to: input.to,
    subject: "Your temporary CareerPilot job portal password",
    text: [
      `Hi ${input.userName},`,
      "",
      intro,
      "",
      `Login email: ${input.to}`,
      `Password: ${input.password}`,
      "",
      "After the first successful portal login, change this temporary password on the employer's website. If you change it, CareerPilot may ask you to sign in again the next time that portal is used.",
      "This password is only for employer job portals - it is not your CareerPilot password.",
      "",
      "- CareerPilot"
    ].join("\n"),
    html: [
      `<p>Hi ${input.userName},</p>`,
      `<p>${intro}</p>`,
      `<p><strong>Login email:</strong> ${input.to}<br/><strong>Temporary password:</strong> <code>${input.password}</code></p>`,
      "<p>After the first successful portal login, change this temporary password on the employer's website. If you change it, CareerPilot may ask you to sign in again the next time that portal is used.</p>",
      "<p>This password is only for employer job portals - it is <strong>not</strong> your CareerPilot password.</p>",
      "<p>- CareerPilot</p>"
    ].join("")
  });
}

export async function getOrCreatePortalCredentials(user: { id: string; email: string; full_name: string }): Promise<PortalCredentials> {
  const profile = await prisma.userProfile.findUnique({ where: { user_id: user.id }, select: { reusable_answers: true } });
  const reusable = reusableAnswersRecord(profile?.reusable_answers);
  const stored = storedCredentials(reusable);

  let password = typeof stored.password === "string" && stored.password.length >= 8 ? stored.password : "";
  let createdAt = typeof stored.createdAt === "string" ? stored.createdAt : "";
  let emailedAt = typeof stored.emailedAt === "string" ? stored.emailedAt : null;
  let changed = false;

  if (!password) {
    password = generatePortalPassword();
    createdAt = new Date().toISOString();
    emailedAt = null;
    changed = true;
  }

  if (!emailedAt) {
    try {
      const delivery = await sendPortalCredentialsEmail({ to: user.email, userName: user.full_name, password });
      if (delivery.status === "sent") {
        emailedAt = new Date().toISOString();
        changed = true;
      }
    } catch (error) {
      console.warn("portal_credentials.email_failed", error instanceof Error ? error.message : error);
    }
  }

  if (changed) {
    const nextReusable = { ...reusable, portalCredentials: { password, createdAt, emailedAt } };
    await prisma.userProfile.upsert({
      where: { user_id: user.id },
      update: { reusable_answers: nextReusable },
      create: { user_id: user.id, reusable_answers: nextReusable }
    });
  }

  return { email: user.email, password, createdAt, emailedAt };
}
