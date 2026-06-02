import { NextRequest } from "next/server";
import { canReadUserResource } from "@/lib/access-control";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const job = await prisma.jobListing.findUnique({
    where: { id },
    include: { generated_resumes: { orderBy: { created_at: "desc" } }, applications: true, drafts: true }
  });
  if (!job) return apiError("Job not found", 404);
  if (!canReadUserResource(auth.user, job.user_id)) return apiError("Forbidden", 403);

  return ok({ job });
}
