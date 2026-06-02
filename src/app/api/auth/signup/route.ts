import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";
import { signupSchema } from "@/lib/validators";
import { hashPassword } from "@/lib/password";
import { attachSessionCookie, createSessionToken } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  try {
    const body = signupSchema.parse(await request.json());
    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) return apiError("An account with this email already exists.", 409);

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

    const response = NextResponse.json({ user });
    return attachSessionCookie(response, await createSessionToken(user));
  } catch (error) {
    return apiError("Signup failed", 400, error instanceof Error ? error.message : error);
  }
}
