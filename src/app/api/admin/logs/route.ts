import { NextRequest } from "next/server";
import { ok, requireRouteAdmin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;

  const logs = await prisma.auditLog.findMany({
    orderBy: { created_at: "desc" },
    include: { user: { select: { email: true, full_name: true } } },
    take: 250
  });

  await logAudit({ userId: auth.user.id, action: "admin.logs.view", entityType: "audit_log" });
  return ok({ logs });
}
