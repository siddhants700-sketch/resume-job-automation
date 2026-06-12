import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const { jobId } = await params;
    const job = await prisma.jobListing.findFirst({
      where: { id: jobId, user_id: auth.user.id },
      include: { applications: { select: { application_status: true } } }
    });
    if (!job) return apiError("Job not found.", 404);
    if (job.status === "applied" || job.applications.some((application) => application.application_status === "submitted")) {
      return apiError("Applied jobs cannot be removed from the queue.", 409);
    }

    await prisma.jobListing.update({
      where: { id: job.id },
      data: { status: "saved" }
    });
    await logAudit({
      userId: auth.user.id,
      action: "autopilot.queue.remove",
      entityType: "job_listing",
      entityId: job.id,
      metadata: { previousStatus: job.status }
    });

    return ok({ removed: true, jobId: job.id });
  } catch (error) {
    return apiError("Could not remove the job from Autopilot.", 400, error instanceof Error ? error.message : error);
  }
}
