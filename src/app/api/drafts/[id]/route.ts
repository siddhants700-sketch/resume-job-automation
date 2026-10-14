import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { canMutateUserResource, canReadUserResource } from "@/lib/access-control";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { draftUpdateSchema } from "@/lib/validators";
import { mergeDraftAnswers } from "@/lib/draft-progress";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const draft = await prisma.applicationDraft.findUnique({ where: { id }, include: { job_listing: true } });
  if (!draft) return apiError("Draft not found", 404);
  if (!canReadUserResource(auth.user, draft.user_id)) return apiError("Forbidden", 403);
  return ok({ draft });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const draft = await prisma.applicationDraft.findUnique({ where: { id } });
  if (!draft) return apiError("Draft not found", 404);
  if (!canMutateUserResource(auth.user, draft.user_id)) return apiError("Forbidden", 403);

  try {
    const body = draftUpdateSchema.parse(await parseJson(request));
    const { answers, accepted, remaining } = mergeDraftAnswers(draft.user_answers, body.user_answers, draft.missing_fields);
    if (body.status === "completed" && remaining.length) return apiError("Answer the remaining questions before completing this draft.", 422);
    const nextStatus = body.status === "abandoned" ? "abandoned" : remaining.length ? "pending_user_input" : "completed";

    const updated = await prisma.applicationDraft.update({
      where: { id },
      data: {
        user_answers: answers as Prisma.InputJsonValue,
        missing_fields: remaining,
        status: nextStatus
      }
    });

    if (body.save_to_profile) {
      const profile = await prisma.userProfile.findUnique({ where: { user_id: draft.user_id } });
      const reusableAnswers = {
        ...((profile?.reusable_answers as Record<string, unknown> | null) ?? {}),
        ...accepted
      } as Prisma.InputJsonValue;

      await prisma.userProfile.upsert({
        where: { user_id: draft.user_id },
        update: {
          reusable_answers: reusableAnswers
        },
        create: {
          user_id: draft.user_id,
          reusable_answers: reusableAnswers
        }
      });
    }

    await logAudit({ userId: auth.user.id, action: "draft.update", entityType: "application_draft", entityId: id, metadata: { remaining } });
    return ok({ draft: updated });
  } catch (error) {
    return apiError("Draft update failed", 400, error instanceof Error ? error.message : error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const draft = await prisma.applicationDraft.findUnique({
    where: { id },
    include: { job_listing: { include: { applications: { select: { application_status: true } } } } }
  });
  if (!draft) return apiError("Draft not found", 404);
  if (!canMutateUserResource(auth.user, draft.user_id)) return apiError("Forbidden", 403);
  if (draft.job_listing.applications.some((application) => application.application_status === "submitted")) {
    return apiError("Applied jobs cannot be removed from Drafts.", 409);
  }

  try {
    await prisma.$transaction([
      prisma.applicationDraft.deleteMany({ where: { user_id: draft.user_id, job_listing_id: draft.job_listing_id } }),
      prisma.application.deleteMany({
        where: { user_id: draft.user_id, job_listing_id: draft.job_listing_id, application_status: { not: "submitted" } }
      }),
      prisma.jobListing.update({ where: { id: draft.job_listing_id }, data: { status: "saved" } })
    ]);
    await logAudit({
      userId: auth.user.id,
      action: "draft.remove",
      entityType: "application_draft",
      entityId: id,
      metadata: { jobId: draft.job_listing_id }
    });
    return ok({ removed: true, draftId: id, jobId: draft.job_listing_id });
  } catch (error) {
    return apiError("Draft removal failed", 400, error instanceof Error ? error.message : error);
  }
}
