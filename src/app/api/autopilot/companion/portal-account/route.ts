import { NextRequest } from "next/server";
import { apiError, ok, parseJson } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { getOrCreatePortalAliasCredentials } from "@/lib/portal-credentials";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type PortalAccountRequest = {
  portal?: unknown;
  company?: unknown;
  scope?: unknown;
  forceScoped?: unknown;
  aliasStyle?: unknown;
};

function asString(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  const token = bearerToken(request.headers.get("authorization"));
  const payload = await readCompanionToken(token);
  if (!payload) return apiError("Unauthorized companion request.", 401);

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, full_name: true, is_active: true }
  });
  if (!user?.is_active) return apiError("Companion user is inactive.", 401);

  const body = await parseJson<PortalAccountRequest>(request);
  const portal = asString(body.portal);
  const company = asString(body.company);
  const scope = asString(body.scope, 240);
  const forceScoped = body.forceScoped === true;
  const aliasStyle = body.aliasStyle === "dot" ? "dot" : "plus";
  if (!portal) return apiError("Employer portal is required.", 400);

  const credentials = await getOrCreatePortalAliasCredentials(user, { portal, company, scope, forceScoped, aliasStyle });
  if (!credentials) {
    return ok({
      available: false,
      reason: "Automatic user-owned aliases are currently available only for Gmail addresses."
    });
  }

  return ok({
    available: true,
    credentials: { email: credentials.email, password: credentials.password },
    emailed: Boolean(credentials.emailedAt),
    reused: Boolean(credentials.reused),
    scopeMatched: Boolean(credentials.scopeMatched),
    canCreateScoped: Boolean(credentials.canCreateScoped)
  });
}
