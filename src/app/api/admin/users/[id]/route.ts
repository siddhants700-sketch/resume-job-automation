import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteAdmin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      profile: true,
      skills: true,
      work_experience: true,
      education: true,
      job_listings: { orderBy: { updated_at: "desc" }, take: 50 },
      generated_resumes: { orderBy: { created_at: "desc" }, take: 50 },
      applications: { orderBy: { updated_at: "desc" }, include: { job_listing: true }, take: 50 },
      drafts: { orderBy: { updated_at: "desc" }, include: { job_listing: true }, take: 50 }
    }
  });

  if (!user) return apiError("User not found", 404);
  await logAudit({ userId: auth.user.id, action: "admin.user.view", entityType: "user", entityId: id });
  return ok({ user });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteAdmin(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const body = (await parseJson(request)) as { is_active?: boolean; reset_access?: boolean };

  const data: { is_active?: boolean } = {};
  if (typeof body.is_active === "boolean") data.is_active = body.is_active;

  const user = await prisma.user.update({
    where: { id },
    data,
    select: { id: true, email: true, full_name: true, role: true, is_active: true }
  });

  await logAudit({
    userId: auth.user.id,
    action: body.reset_access ? "admin.user.reset_access" : "admin.user.update",
    entityType: "user",
    entityId: id,
    metadata: { is_active: body.is_active, reset_access: body.reset_access }
  });

  return ok({ user });
}
