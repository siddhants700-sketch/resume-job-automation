import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";
import { signupSchema } from "@/lib/validators";
import { hashPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";
import { issueEmailVerificationOtp } from "@/lib/email-verification";

export async function POST(request: NextRequest) {
  try {
    const body = signupSchema.parse(await request.json());
    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing?.email_verified_at) return apiError("An account with this email already exists.", 409);
    if (existing) {
      const emailResult = await issueEmailVerificationOtp(existing);
      return NextResponse.json({
        requiresEmailVerification: true,
        email: existing.email,
        emailDelivery: emailResult.status,
        warning: emailResult.status === "skipped" ? emailResult.reason : undefined,
        debugCode: emailResult.debugCode
      });
    }

    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase(),
        full_name: body.full_name,
        password_hash: await hashPassword(body.password),
        role: "user",
        profile: { create: {} }
      },
      select: { id: true, email: true, full_name: true, role: true, is_active: true }
    });

    await logAudit({ userId: user.id, action: "auth.signup", entityType: "user", entityId: user.id });
    const emailResult = await issueEmailVerificationOtp(user);

    return NextResponse.json(
      {
        requiresEmailVerification: true,
        email: user.email,
        emailDelivery: emailResult.status,
        warning: emailResult.status === "skipped" ? emailResult.reason : undefined,
        debugCode: emailResult.debugCode
      },
      { status: 201 }
    );
  } catch (error) {
    return apiError("Signup failed", 400, error instanceof Error ? error.message : error);
  }
}
