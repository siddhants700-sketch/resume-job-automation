import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { getProfileBundle } from "@/lib/profile";
import { profileSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const profile = await getProfileBundle(auth.user.id);
  return ok({ profile });
}

export async function PUT(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = profileSchema.parse(await parseJson(request));
    const { full_name, ...profileData } = body;

    await prisma.$transaction([
      ...(full_name
        ? [
            prisma.user.update({
              where: { id: auth.user.id },
              data: { full_name }
            })
          ]
        : []),
      prisma.userProfile.upsert({
        where: { user_id: auth.user.id },
        update: profileData,
        create: {
          user_id: auth.user.id,
          ...profileData
        }
      })
    ]);

    await logAudit({ userId: auth.user.id, action: "profile.update", entityType: "profile", entityId: auth.user.id });
    return ok({ profile: await getProfileBundle(auth.user.id) });
  } catch (error) {
    return apiError("Profile update failed", 400, error instanceof Error ? error.message : error);
  }
}
