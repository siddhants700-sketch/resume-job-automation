import { NextRequest } from "next/server";
import { ok, requireRouteAdmin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;

  const users = await prisma.user.findMany({
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      email: true,
      full_name: true,
      role: true,
      is_active: true,
      created_at: true,
      _count: {
        select: {
          job_listings: true,
          generated_resumes: true,
          applications: true,
          drafts: true
        }
      }
    }
  });

  await logAudit({ userId: auth.user.id, action: "admin.users.view", entityType: "user" });
  return ok({ users });
}
