import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";
import { loginSchema } from "@/lib/validators";
import { verifyPassword } from "@/lib/password";
import { attachSessionCookie, createSessionToken } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { issueEmailVerificationOtp } from "@/lib/email-verification";

export async function POST(request: NextRequest) {
  try {
    const body = loginSchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user || !user.is_active) return apiError("Invalid credentials", 401);
    if (!user.signup_completed_at) return apiError("Complete email verification signup before signing in.", 403);

    const valid = await verifyPassword(body.password, user.password_hash);
    if (!valid) return apiError("Invalid credentials", 401);

    if (!user.email_verified_at) {
      const emailResult = await issueEmailVerificationOtp(user);
      return NextResponse.json({
        requiresEmailVerification: true,
        email: user.email,
        emailDelivery: emailResult.status,
        warning: emailResult.status === "skipped" ? emailResult.reason : undefined,
        debugCode: emailResult.debugCode
      });
    }

    await logAudit({ userId: user.id, action: "auth.login", entityType: "user", entityId: user.id });
    const safeUser = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active
    };
    const response = NextResponse.json({ user: safeUser });
    return attachSessionCookie(response, await createSessionToken(user));
  } catch (error) {
    return apiError("Login failed", 400, error instanceof Error ? error.message : error);
  }
}
