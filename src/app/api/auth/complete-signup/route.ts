import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { verifyEmailOtp } from "@/lib/email-verification";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { attachSessionCookie, createSessionToken } from "@/lib/session";
import { completeSignupSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = completeSignupSchema.parse(await request.json());
    const verification = await verifyEmailOtp(body.email, body.code, { allowAlreadyVerified: false });
    if (!verification.ok || !verification.user) return apiError(verification.error ?? "Verification failed", 400);
    if (verification.user.signup_completed_at) return apiError("An account with this email already exists.", 409);

    const user = await prisma.user.update({
      where: { id: verification.user.id },
      data: {
        password_hash: await hashPassword(body.password),
        signup_completed_at: new Date(),
        profile: { upsert: { create: {}, update: {} } }
      }
    });

    await logAudit({ userId: user.id, action: "auth.signup_completed", entityType: "user", entityId: user.id });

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
    return apiError("Signup completion failed", 400, error instanceof Error ? error.message : error);
  }
}
