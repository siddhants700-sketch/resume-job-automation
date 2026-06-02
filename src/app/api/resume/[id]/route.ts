import { NextRequest } from "next/server";
import { canReadUserResource } from "@/lib/access-control";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const resume = await prisma.generatedResume.findUnique({ where: { id }, include: { job_listing: true } });
  if (!resume) return apiError("Resume not found", 404);
  if (!canReadUserResource(auth.user, resume.user_id)) return apiError("Forbidden", 403);
  return ok({ resume });
}
