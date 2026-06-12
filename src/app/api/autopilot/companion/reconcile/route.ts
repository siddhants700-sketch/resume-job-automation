import { NextRequest } from "next/server";
import { apiError, ok } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const token = bearerToken(request.headers.get("authorization"));
  const payload = await readCompanionToken(token);
  if (!payload) return apiError("Unauthorized companion request.", 401);

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, is_active: true }
  });
  if (!user?.is_active) return apiError("Companion user is inactive.", 401);

  const applications = await prisma.application.findMany({
    where: {
      user_id: user.id,
      application_status: { in: ["failed", "needs_user_info", "draft"] },
      job_listing: { job_url: { contains: "linkedin.com/jobs/" } }
    },
    orderBy: { updated_at: "desc" },
    take: 20,
    include: {
      job_listing: {
        select: { id: true, job_title: true, company_name: true, job_url: true }
      }
    }
  });

  return ok({
    callbackUrl: `${new URL(request.url).origin}/api/autopilot/runner-callback`,
    jobs: applications.map((application) => ({
      id: application.job_listing.id,
      applicationId: application.id,
      title: application.job_listing.job_title,
      company: application.job_listing.company_name,
      url: application.job_listing.job_url
    }))
  });
}
