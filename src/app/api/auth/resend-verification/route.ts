import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { issueEmailVerificationOtp } from "@/lib/email-verification";
import { resendVerificationSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = resendVerificationSchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user || !user.is_active) return apiError("Account not found", 404);
    if (user.email_verified_at && user.signup_completed_at) return NextResponse.json({ alreadyVerified: true });

    const emailResult = await issueEmailVerificationOtp(user);
    return NextResponse.json({
      requiresEmailVerification: true,
      email: user.email,
      emailDelivery: emailResult.status,
      warning: emailResult.status === "skipped" ? emailResult.reason : undefined,
      debugCode: emailResult.debugCode
    });
  } catch (error) {
    return apiError("Could not resend code", 400, error instanceof Error ? error.message : error);
  }
}
