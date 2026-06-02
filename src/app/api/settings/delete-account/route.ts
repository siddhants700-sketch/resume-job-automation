import { NextRequest, NextResponse } from "next/server";
import { apiError, parseJson, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { clearSessionCookie } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const body = (await parseJson(request)) as { confirmation?: string };
  if (body.confirmation !== "DELETE") return apiError("Type DELETE to confirm account deletion.", 422);

  await logAudit({ userId: auth.user.id, action: "settings.delete_account", entityType: "user", entityId: auth.user.id });
  await prisma.user.delete({ where: { id: auth.user.id } });
  return clearSessionCookie(NextResponse.json({ ok: true }));
}
