import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { selectJobsSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = selectJobsSchema.parse(await parseJson(request));
    const result = await prisma.jobListing.updateMany({
      where: { id: { in: body.jobIds }, user_id: auth.user.id },
      data: { status: "selected" }
    });

    await logAudit({
      userId: auth.user.id,
      action: "jobs.select",
      entityType: "job_listing",
      metadata: { jobIds: body.jobIds, updated: result.count }
    });

    return ok({ selected: result.count });
  } catch (error) {
    return apiError("Job selection failed", 400, error instanceof Error ? error.message : error);
  }
}
