import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { certificationSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = certificationSchema.parse(await parseJson(request));
    const certification = await prisma.certification.create({ data: { user_id: auth.user.id, ...body } });
    await logAudit({ userId: auth.user.id, action: "profile.certification.create", entityType: "certification", entityId: certification.id });
    return ok({ certification }, { status: 201 });
  } catch (error) {
    return apiError("Could not add certification", 400, error instanceof Error ? error.message : error);
  }
}
