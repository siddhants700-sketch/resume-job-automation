import { NextRequest } from "next/server";
import { ApplicationStatus } from "@prisma/client";
import { canMutateUserResource, canReadUserResource } from "@/lib/access-control";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { statusSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const application = await prisma.application.findUnique({
    where: { id },
    include: { job_listing: true, generated_resume: true }
  });
  if (!application) return apiError("Application not found", 404);
  if (!canReadUserResource(auth.user, application.user_id)) return apiError("Forbidden", 403);
  return ok({ application });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const application = await prisma.application.findUnique({ where: { id } });
  if (!application) return apiError("Application not found", 404);
  if (!canMutateUserResource(auth.user, application.user_id)) return apiError("Forbidden", 403);

  try {
    const body = statusSchema.parse(await parseJson(request));
    if (!Object.values(ApplicationStatus).includes(body.status as ApplicationStatus)) return apiError("Invalid application status", 400);
    const updated = await prisma.application.update({
      where: { id },
      data: {
        application_status: body.status as ApplicationStatus,
        notes: body.notes ?? application.notes
      }
    });
    await logAudit({ userId: auth.user.id, action: "application.status.update", entityType: "application", entityId: id, metadata: { status: body.status } });
    return ok({ application: updated });
  } catch (error) {
    return apiError("Application update failed", 400, error instanceof Error ? error.message : error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const application = await prisma.application.findUnique({
    where: { id },
    include: { job_listing: { select: { status: true } } }
  });
  if (!application) return apiError("Application not found", 404);
  if (!canMutateUserResource(auth.user, application.user_id)) return apiError("Forbidden", 403);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.applicationDraft.deleteMany({
        where: {
          user_id: application.user_id,
          job_listing_id: application.job_listing_id,
          status: { not: "completed" }
        }
      });
      await tx.application.delete({ where: { id } });
      const remainingApplications = await tx.application.count({ where: { job_listing_id: application.job_listing_id } });
      if (remainingApplications === 0 && application.application_status !== "submitted" && application.job_listing.status !== "unavailable") {
        await tx.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "saved" } });
      }
    });
    await logAudit({
      userId: auth.user.id,
      action: "application.delete",
      entityType: "application",
      entityId: id,
      metadata: { jobListingId: application.job_listing_id, status: application.application_status }
    });
    return ok({ removed: true, applicationId: id, jobId: application.job_listing_id });
  } catch (error) {
    return apiError("Application delete failed", 400, error instanceof Error ? error.message : error);
  }
}
