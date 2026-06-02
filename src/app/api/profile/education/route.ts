import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { educationSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = educationSchema.parse(await parseJson(request));
    const education = await prisma.education.create({ data: { user_id: auth.user.id, ...body } });
    await logAudit({ userId: auth.user.id, action: "profile.education.create", entityType: "education", entityId: education.id });
    return ok({ education }, { status: 201 });
  } catch (error) {
    return apiError("Could not add education", 400, error instanceof Error ? error.message : error);
  }
}
