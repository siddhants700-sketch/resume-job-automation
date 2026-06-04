import { NextRequest } from "next/server";
import { ok, requireRouteUser } from "@/lib/api";
import { createCompanionToken } from "@/lib/autopilot-companion";
import { logAudit } from "@/lib/audit";

function appOrigin(request: NextRequest) {
  return process.env.APP_URL?.replace(/\/+$/, "") || new URL(request.url).origin;
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const token = await createCompanionToken(auth.user);
  const origin = appOrigin(request);
  const launchUrl = `careerpilot://start?appUrl=${encodeURIComponent(origin)}&token=${encodeURIComponent(token)}`;
  const command = `pnpm --dir runner install && pnpm --dir runner exec playwright install chromium && CAREERPILOT_APP_URL="${origin}" CAREERPILOT_COMPANION_TOKEN="${token}" pnpm --dir runner companion`;

  await logAudit({
    userId: auth.user.id,
    action: "autopilot.companion_token_created",
    entityType: "autopilot_companion",
    entityId: auth.user.id
  });

  return ok({
    token,
    appUrl: origin,
    launchUrl,
    expiresInDays: 30,
    command
  });
}
