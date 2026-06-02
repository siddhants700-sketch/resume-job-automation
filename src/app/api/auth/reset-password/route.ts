import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { resetPasswordSchema } from "@/lib/validators";
import { completePasswordReset } from "@/lib/password-reset";
import { attachSessionCookie, createSessionToken } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  try {
    const body = resetPasswordSchema.parse(await request.json());
    const result = await completePasswordReset(body);
    if (!result.ok || !result.user) return apiError(result.error ?? "Password reset failed", 400);

    await logAudit({ userId: result.user.id, action: "auth.password_reset_completed", entityType: "user", entityId: result.user.id });

    const safeUser = {
      id: result.user.id,
      email: result.user.email,
      full_name: result.user.full_name,
      role: result.user.role,
      is_active: result.user.is_active
    };
    const response = NextResponse.json({ user: safeUser });
    return attachSessionCookie(response, await createSessionToken(result.user));
  } catch (error) {
    return apiError("Password reset failed", 400, error instanceof Error ? error.message : error);
  }
}
