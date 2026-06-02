import { NextRequest } from "next/server";
import { JobStatus } from "@prisma/client";
import { ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { canAccessAdmin } from "@/lib/access-control";

export async function GET(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as JobStatus | null;
  const userId = searchParams.get("userId");
  const where = {
    ...(canAccessAdmin(auth.user) && userId ? { user_id: userId } : { user_id: auth.user.id }),
    ...(status ? { status } : {})
  };

  const jobs = await prisma.jobListing.findMany({
    where,
    orderBy: { updated_at: "desc" },
    include: { generated_resumes: { orderBy: { created_at: "desc" }, take: 1 }, applications: { orderBy: { created_at: "desc" }, take: 1 } }
  });

  return ok({ jobs });
}
