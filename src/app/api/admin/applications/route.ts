import { NextRequest } from "next/server";
import { ok, requireRouteAdmin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;

  const applications = await prisma.application.findMany({
    orderBy: { updated_at: "desc" },
    include: {
      user: { select: { id: true, email: true, full_name: true } },
      job_listing: true,
      generated_resume: true
    },
    take: 200
  });

  await logAudit({ userId: auth.user.id, action: "admin.applications.view", entityType: "application" });
  return ok({ applications });
}
