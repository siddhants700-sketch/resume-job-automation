import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { attachAuthCookies, getRecentLoginUserFromRequest } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  try {
    const user = await getRecentLoginUserFromRequest(request);
    if (!user) return apiError("No recent login found.", 401);

    await logAudit({ userId: user.id, action: "auth.recent_login_restored", entityType: "user", entityId: user.id });
    const safeUser = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active
    };
    const response = NextResponse.json({ user: safeUser });
    return attachAuthCookies(response, user);
  } catch (error) {
    return apiError("Recent login restore failed", 400, error instanceof Error ? error.message : error);
  }
}
