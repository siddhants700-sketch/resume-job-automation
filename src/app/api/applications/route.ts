import { NextRequest } from "next/server";
import { ApplicationStatus } from "@prisma/client";
import { ok, requireRouteUser } from "@/lib/api";
import { canAccessAdmin } from "@/lib/access-control";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as ApplicationStatus | null;
  const userId = searchParams.get("userId");
  const where = {
    ...(canAccessAdmin(auth.user) && userId ? { user_id: userId } : { user_id: auth.user.id }),
    ...(status ? { application_status: status } : {})
  };

  const applications = await prisma.application.findMany({
    where,
    orderBy: { updated_at: "desc" },
    include: { job_listing: true, generated_resume: true }
  });

  return ok({ applications });
}
