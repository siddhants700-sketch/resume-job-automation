import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { checkJobAvailability } from "@/lib/job-availability";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<{ applicationIds?: unknown }>(request);
    const applicationIds = Array.isArray(body.applicationIds)
      ? body.applicationIds.filter((id): id is string => typeof id === "string" && Boolean(id.trim())).slice(0, 30)
      : [];

    const applications = await prisma.application.findMany({
      where: {
        user_id: auth.user.id,
        application_status: { in: ["draft", "ready_for_review", "failed", "needs_user_info"] },
        ...(applicationIds.length ? { id: { in: applicationIds } } : {})
      },
      orderBy: { updated_at: "desc" },
      take: 30,
      select: {
        id: true,
        job_listing_id: true,
        job_listing: {
          select: {
            id: true,
            user_id: true,
            job_url: true,
            external_apply_url: true,
            status: true
          }
        }
      }
    });

    const checked = [];
    for (const application of applications) {
      if (application.job_listing.status === "applied") continue;
      const result = await checkJobAvailability(application.job_listing);
      if (result.status === "unavailable") {
        await prisma.jobListing.updateMany({
          where: { id: application.job_listing_id, user_id: auth.user.id, status: { not: "applied" } },
          data: { status: "unavailable" }
        });
        await logAudit({
          userId: auth.user.id,
          action: "job.availability.unavailable",
          entityType: "job_listing",
          entityId: application.job_listing_id,
          metadata: { applicationId: application.id, checkedUrl: result.checkedUrl, reason: result.reason }
        });
      }
      checked.push({
        applicationId: application.id,
        jobId: application.job_listing_id,
        status: result.status,
        reason: result.status === "unavailable" ? result.reason : undefined
      });
    }

    return ok({
      checked,
      unavailableApplicationIds: checked.filter((item) => item.status === "unavailable").map((item) => item.applicationId),
      unavailableJobIds: checked.filter((item) => item.status === "unavailable").map((item) => item.jobId)
    });
  } catch (error) {
    return apiError("Could not check job availability.", 400, error instanceof Error ? error.message : error);
  }
}
