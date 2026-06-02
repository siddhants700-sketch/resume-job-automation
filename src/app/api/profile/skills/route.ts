import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { skillSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = skillSchema.parse(await parseJson(request));
    const skill = await prisma.skill.upsert({
      where: { user_id_name: { user_id: auth.user.id, name: body.name } },
      update: body,
      create: { user_id: auth.user.id, ...body }
    });
    await logAudit({ userId: auth.user.id, action: "profile.skill.upsert", entityType: "skill", entityId: skill.id });
    return ok({ skill }, { status: 201 });
  } catch (error) {
    return apiError("Could not save skill", 400, error instanceof Error ? error.message : error);
  }
}
