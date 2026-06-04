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
    const [appliedJobs, submittedApplications] = await Promise.all([
      prisma.jobListing.findMany({
        where: {
          id: { in: body.jobIds },
          user_id: auth.user.id,
          status: "applied"
        },
        select: { id: true, job_title: true, company_name: true }
      }),
      prisma.application.findMany({
        where: {
          user_id: auth.user.id,
          job_listing_id: { in: body.jobIds },
          application_status: "submitted"
        },
        include: { job_listing: { select: { id: true, job_title: true, company_name: true } } }
      })
    ]);
    const alreadyApplied = new Map<string, string>();
    appliedJobs.forEach((job) => {
      alreadyApplied.set(job.id, `${job.job_title} at ${job.company_name}`);
    });
    submittedApplications.forEach((application) => {
      alreadyApplied.set(application.job_listing.id, `${application.job_listing.job_title} at ${application.job_listing.company_name}`);
    });
    if (alreadyApplied.size) {
      return apiError(`Already applied to: ${Array.from(alreadyApplied.values()).join(", ")}. CareerPilot will not add the same job again.`, 409);
    }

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
