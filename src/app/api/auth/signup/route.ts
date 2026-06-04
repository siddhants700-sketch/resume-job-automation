import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";
import { signupSchema } from "@/lib/validators";
import { hashPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";
import { issueEmailVerificationOtp } from "@/lib/email-verification";
import { inviteCodeMatches } from "@/lib/invite";

export async function POST(request: NextRequest) {
  try {
    const body = signupSchema.parse(await request.json());
    if (!inviteCodeMatches(body.invite_code)) return apiError("This private beta needs a valid invite code.", 403);
    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing?.signup_completed_at) return apiError("An account with this email already exists.", 409);
    if (existing) {
      const updatedUser = await prisma.user.update({
        where: { id: existing.id },
        data: {
          full_name: body.full_name,
          email_verified_at: null,
          email_otp_hash: null,
          email_otp_expires_at: null,
          email_otp_sent_at: null,
          email_otp_attempts: 0
        }
      });
      const emailResult = await issueEmailVerificationOtp(updatedUser);
      return NextResponse.json({
        requiresEmailVerification: true,
        requiresPasswordSetup: true,
        email: existing.email,
        emailDelivery: emailResult.status,
        warning: emailResult.status === "skipped" ? emailResult.reason : undefined
      });
    }

    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase(),
        full_name: body.full_name,
        password_hash: await hashPassword(randomUUID()),
        role: "user"
      },
      select: { id: true, email: true, full_name: true, role: true, is_active: true }
    });

    await logAudit({ userId: user.id, action: "auth.signup", entityType: "user", entityId: user.id });
    const emailResult = await issueEmailVerificationOtp(user);

    return NextResponse.json(
      {
        requiresEmailVerification: true,
        requiresPasswordSetup: true,
        email: user.email,
        emailDelivery: emailResult.status,
        warning: emailResult.status === "skipped" ? emailResult.reason : undefined
      },
      { status: 201 }
    );
  } catch (error) {
    return apiError("Signup failed", 400, error instanceof Error ? error.message : error);
  }
}
