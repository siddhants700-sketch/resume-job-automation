import { NextRequest } from "next/server";
import { canMutateUserResource } from "@/lib/access-control";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const draft = await prisma.applicationDraft.findUnique({ where: { id }, include: { job_listing: true } });
  if (!draft) return apiError("Draft not found", 404);
  if (!canMutateUserResource(auth.user, draft.user_id)) return apiError("Forbidden", 403);
  if (draft.missing_fields.length) return apiError("Draft still has missing fields.", 422, draft.missing_fields);

  const [updatedDraft, application] = await prisma.$transaction([
    prisma.applicationDraft.update({ where: { id }, data: { status: "completed" } }),
    prisma.application.updateMany({
      where: { user_id: draft.user_id, job_listing_id: draft.job_listing_id },
      data: { application_status: "ready_for_review" }
    }),
    prisma.jobListing.update({ where: { id: draft.job_listing_id }, data: { status: "ready_for_review" } })
  ]);

  await logAudit({ userId: auth.user.id, action: "draft.continue", entityType: "application_draft", entityId: id });
  return ok({ draft: updatedDraft, applicationUpdate: application });
}
