import { NextRequest } from "next/server";
import { ok, requireRouteUser } from "@/lib/api";
import { canAccessAdmin } from "@/lib/access-control";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  const drafts = await prisma.applicationDraft.findMany({
    where: canAccessAdmin(auth.user) && userId ? { user_id: userId } : { user_id: auth.user.id },
    orderBy: { updated_at: "desc" },
    include: { job_listing: true }
  });

  return ok({ drafts });
}
