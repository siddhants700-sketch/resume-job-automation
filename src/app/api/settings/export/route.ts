import { NextRequest } from "next/server";
import { ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const data = await prisma.user.findUnique({
    where: { id: auth.user.id },
    include: {
      profile: true,
      education: true,
      work_experience: true,
      projects: true,
      skills: true,
      certifications: true,
      search_preferences: true,
      job_listings: true,
      generated_resumes: true,
      applications: true,
      drafts: true
    }
  });

  await logAudit({ userId: auth.user.id, action: "settings.export", entityType: "user", entityId: auth.user.id });
  return ok({ exportedAt: new Date().toISOString(), data });
}
