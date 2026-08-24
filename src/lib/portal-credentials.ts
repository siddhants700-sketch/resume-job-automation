import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { sendTransactionalEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

export type PortalCredentials = {
  email: string;
  password: string;
  createdAt: string;
  emailedAt: string | null;
  reused?: boolean;
  scopeMatched?: boolean;
  canCreateScoped?: boolean;
  aliasStyle?: PortalAliasStyle;
};

export type PortalAliasStyle = "plus" | "dot";

type StoredPortalCredentials = {
  password?: unknown;
  createdAt?: unknown;
  emailedAt?: unknown;
};

type StoredPortalAliasCredentials = StoredPortalCredentials & {
  email?: unknown;
  portal?: unknown;
  company?: unknown;
  scope?: unknown;
  aliasStyle?: unknown;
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

function prismaJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character] ?? character);
}

function storedCredentials(reusable: Record<string, unknown>): StoredPortalCredentials {
  const stored = reusable.portalCredentials;
  return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as StoredPortalCredentials) : {};
}

function portalAliases(reusable: Record<string, unknown>): Record<string, StoredPortalAliasCredentials> {
  const stored = reusable.portalAliasCredentials;
  return stored && typeof stored === "object" && !Array.isArray(stored)
    ? { ...(stored as Record<string, StoredPortalAliasCredentials>) }
    : {};
}

function portalAccountKey(portal: string, company: string, scope = "", aliasStyle: PortalAliasStyle = "plus") {
  return createHash("sha256")
    .update(`${portal.trim().toLowerCase()}|${company.trim().toLowerCase()}|${scope.trim().toLowerCase()}|${aliasStyle}`)
    .digest("hex")
    .slice(0, 20);
}

function dottedGmailAlias(local: string, salt: string) {
  const compact = local.split("+")[0].replace(/\./g, "");
  if (compact.length < 4) return "";
  const boundaries = Array.from({ length: compact.length - 1 }, (_, index) => index + 1);
  const digest = createHash("sha256").update(salt).digest();
  const desired = Math.min(3, Math.max(1, Math.floor(compact.length / 4)));
  const selected = new Set<number>();
  for (const byte of digest) {
    if (selected.size >= desired) break;
    const boundary = boundaries[byte % boundaries.length];
    if (boundary > 0 && boundary < compact.length) selected.add(boundary);
  }
  if (!selected.size) selected.add(Math.floor(compact.length / 2));
  return compact
    .split("")
    .map((character, index) => (selected.has(index) ? `.${character}` : character))
    .join("");
}

export function userOwnedPortalAlias(
  email: string,
  company: string,
  portal: string,
  scope = "",
  options: { style?: PortalAliasStyle } = {}
) {
  const [local, rawDomain] = email.trim().toLowerCase().split("@");
  const domain = rawDomain === "googlemail.com" ? "gmail.com" : rawDomain;
  if (!local || domain !== "gmail.com") return "";
  const style = options.style === "dot" ? "dot" : "plus";
  const baseLocal = local.split("+")[0];
  if (style === "dot") {
    const dotted = dottedGmailAlias(baseLocal, `${portal}|${company}|${scope}`);
    return dotted ? `${dotted}@gmail.com` : "";
  }
  const companySlug = company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 18);
  const suffix = createHash("sha256").update(`${portal}|${company}|${scope}`).digest("hex").slice(0, 6);
  return `${baseLocal}+careerpilot-${companySlug || "portal"}-${suffix}@gmail.com`;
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

async function sendPortalAliasEmail(input: { to: string; userName: string; loginEmail: string; password: string; company: string; portal: string }) {
  const destination = input.company || input.portal || "employer portal";
  const safeName = escapeHtml(input.userName);
  const safeDestination = escapeHtml(destination);
  const safePortal = escapeHtml(input.portal);
  const safeLogin = escapeHtml(input.loginEmail);
  const safePassword = escapeHtml(input.password);
  return sendTransactionalEmail({
    to: input.to,
    subject: `CareerPilot portal login for ${destination}`,
    text: [
      `Hi ${input.userName},`,
      "",
      `The ${destination} portal reported that your regular email already has an account. With your approved batch permission, CareerPilot prepared a user-owned email alias that still delivers to your real Gmail inbox.`,
      "",
      `Portal: ${input.portal}`,
      `Login email: ${input.loginEmail}`,
      `Temporary password: ${input.password}`,
      "",
      "This is an email alias for your existing inbox, not a fake identity. Keep this message for future portal sign-ins and change the password after the first successful login if the employer permits it.",
      "",
      "- CareerPilot"
    ].join("\n"),
    html: [
      `<p>Hi ${safeName},</p>`,
      `<p>The ${safeDestination} portal reported that your regular email already has an account. With your approved batch permission, CareerPilot prepared a user-owned email alias that still delivers to your real Gmail inbox.</p>`,
      `<p><strong>Portal:</strong> ${safePortal}<br/><strong>Login email:</strong> ${safeLogin}<br/><strong>Temporary password:</strong> <code>${safePassword}</code></p>`,
      "<p>This is an email alias for your existing inbox, not a fake identity. Keep this message for future portal sign-ins and change the password after the first successful login if the employer permits it.</p>",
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

export async function getOrCreatePortalAliasCredentials(
  user: { id: string; email: string; full_name: string },
  input: { portal: string; company: string; scope?: string; forceScoped?: boolean; aliasStyle?: PortalAliasStyle }
): Promise<PortalCredentials | null> {
  const profile = await prisma.userProfile.findUnique({ where: { user_id: user.id }, select: { reusable_answers: true } });
  const reusable = reusableAnswersRecord(profile?.reusable_answers);
  const aliases = portalAliases(reusable);
  const scope = input.scope?.trim().slice(0, 240) || "";
  const aliasStyle = input.aliasStyle === "dot" ? "dot" : "plus";
  const baseKey = portalAccountKey(input.portal, input.company, "", aliasStyle);
  const scopedKey = scope ? portalAccountKey(input.portal, input.company, scope, aliasStyle) : baseKey;
  const matchingEntry = Object.entries(aliases).find(([, value]) =>
    value.portal === input.portal && value.company === input.company && (value.aliasStyle || "plus") === aliasStyle
  );
  const selectedEntry = input.forceScoped
    ? aliases[scopedKey] ? [scopedKey, aliases[scopedKey]] as const : null
    : aliases[scopedKey]
      ? [scopedKey, aliases[scopedKey]] as const
      : aliases[baseKey]
        ? [baseKey, aliases[baseKey]] as const
        : matchingEntry;
  const key = input.forceScoped ? scopedKey : selectedEntry?.[0] || baseKey;
  const stored = selectedEntry?.[1] ?? {};
  const storedEmail = typeof stored.email === "string" ? stored.email : "";
  const loginEmail = storedEmail || userOwnedPortalAlias(
    user.email,
    input.company,
    input.portal,
    key === scopedKey && key !== baseKey ? scope : "",
    { style: aliasStyle }
  );
  if (!loginEmail) return null;
  const reused = Boolean(storedEmail && typeof stored.password === "string" && stored.password.length >= 8);
  const scopeMatched = Boolean(selectedEntry && selectedEntry[0] === scopedKey);
  const canCreateScoped = Boolean(scope && scopedKey !== baseKey && !aliases[scopedKey]);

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
      const delivery = await sendPortalAliasEmail({
        to: user.email,
        userName: user.full_name,
        loginEmail,
        password,
        company: input.company,
        portal: input.portal
      });
      if (delivery.status === "sent") {
        emailedAt = new Date().toISOString();
        changed = true;
      }
    } catch (error) {
      console.warn("portal_alias_credentials.email_failed", error instanceof Error ? error.message : error);
    }
  }

  if (changed || stored.email !== loginEmail) {
    aliases[key] = {
      email: loginEmail,
      password,
      createdAt,
      emailedAt,
      portal: input.portal,
      company: input.company,
      scope: key === scopedKey && key !== baseKey ? scope : "",
      aliasStyle
    };
    const nextReusable = prismaJson({ ...reusable, portalAliasCredentials: aliases });
    await prisma.userProfile.upsert({
      where: { user_id: user.id },
      update: { reusable_answers: nextReusable },
      create: { user_id: user.id, reusable_answers: nextReusable }
    });
  }

  return { email: loginEmail, password, createdAt, emailedAt, reused, scopeMatched, canCreateScoped, aliasStyle };
}
