import { NextRequest } from "next/server";
import { JobStatus } from "@prisma/client";
import { canMutateUserResource } from "@/lib/access-control";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { statusSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const job = await prisma.jobListing.findUnique({ where: { id } });
  if (!job) return apiError("Job not found", 404);
  if (!canMutateUserResource(auth.user, job.user_id)) return apiError("Forbidden", 403);

  try {
    const body = statusSchema.parse(await parseJson(request));
    if (!Object.values(JobStatus).includes(body.status as JobStatus)) return apiError("Invalid job status", 400);
    const updated = await prisma.jobListing.update({ where: { id }, data: { status: body.status as JobStatus } });
    await logAudit({ userId: auth.user.id, action: "jobs.status.update", entityType: "job_listing", entityId: id, metadata: { status: body.status } });
    return ok({ job: updated });
  } catch (error) {
    return apiError("Status update failed", 400, error instanceof Error ? error.message : error);
  }
}
