import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { experienceSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = experienceSchema.parse(await parseJson(request));
    const experience = await prisma.workExperience.create({ data: { user_id: auth.user.id, ...body } });
    await logAudit({ userId: auth.user.id, action: "profile.experience.create", entityType: "work_experience", entityId: experience.id });
    return ok({ experience }, { status: 201 });
  } catch (error) {
    return apiError("Could not add experience", 400, error instanceof Error ? error.message : error);
  }
}
