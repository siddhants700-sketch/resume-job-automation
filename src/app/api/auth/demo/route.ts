import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { attachAuthCookies } from "@/lib/session";

export async function POST() {
  if (process.env.DEMO_MODE !== "true") return apiError("Demo mode is not enabled.", 404);

  const email = (process.env.DEMO_USER_EMAIL || "user@example.com").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.is_active || user.role !== "user" || !user.email_verified_at || !user.signup_completed_at) {
    return apiError("Demo account is not ready. Run the database seed first.", 503);
  }

  await logAudit({ userId: user.id, action: "auth.demo", entityType: "user", entityId: user.id });
  const response = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active
    }
  });
  return attachAuthCookies(response, user);
}
