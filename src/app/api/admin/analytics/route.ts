import { NextRequest } from "next/server";
import { ok, requireRouteAdmin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;

  const [
    users,
    activeUsers,
    jobs,
    resumes,
    draftsPending,
    submittedApplications,
    applicationsByStatus,
    jobsByStatus
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { is_active: true } }),
    prisma.jobListing.count(),
    prisma.generatedResume.count(),
    prisma.applicationDraft.count({ where: { status: "pending_user_input" } }),
    prisma.application.count({ where: { application_status: "submitted" } }),
    prisma.application.groupBy({ by: ["application_status"], _count: true }),
    prisma.jobListing.groupBy({ by: ["status"], _count: true })
  ]);

  await logAudit({ userId: auth.user.id, action: "admin.analytics.view", entityType: "analytics" });
  return ok({
    analytics: {
      users,
      activeUsers,
      jobs,
      resumes,
      draftsPending,
      submittedApplications,
      applicationsByStatus,
      jobsByStatus
    }
  });
}
