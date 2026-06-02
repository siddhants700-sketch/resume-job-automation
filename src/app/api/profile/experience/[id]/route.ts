import { NextRequest } from "next/server";
import { canMutateUserResource } from "@/lib/access-control";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { experienceSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const existing = await prisma.workExperience.findUnique({ where: { id } });
  if (!existing) return apiError("Experience not found", 404);
  if (!canMutateUserResource(auth.user, existing.user_id)) return apiError("Forbidden", 403);

  try {
    const body = experienceSchema.partial().parse(await parseJson(request));
    const experience = await prisma.workExperience.update({ where: { id }, data: body });
    await logAudit({ userId: auth.user.id, action: "profile.experience.update", entityType: "work_experience", entityId: id });
    return ok({ experience });
  } catch (error) {
    return apiError("Could not update experience", 400, error instanceof Error ? error.message : error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const existing = await prisma.workExperience.findUnique({ where: { id } });
  if (!existing) return apiError("Experience not found", 404);
  if (!canMutateUserResource(auth.user, existing.user_id)) return apiError("Forbidden", 403);

  await prisma.workExperience.delete({ where: { id } });
  await logAudit({ userId: auth.user.id, action: "profile.experience.delete", entityType: "work_experience", entityId: id });
  return ok({ ok: true });
}
