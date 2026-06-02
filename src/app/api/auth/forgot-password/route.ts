import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api";
import { forgotPasswordSchema } from "@/lib/validators";
import { issuePasswordReset } from "@/lib/password-reset";
import { logAudit } from "@/lib/audit";

const genericMessage = "If an active account exists for that email, a reset link has been sent.";

export async function POST(request: NextRequest) {
  try {
    const body = forgotPasswordSchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    const response: { message: string; resetDelivery?: string; warning?: string; debugResetUrl?: string } = {
      message: genericMessage
    };

    if (user?.is_active) {
      const emailResult = await issuePasswordReset(user);
      await logAudit({ userId: user.id, action: "auth.password_reset_requested", entityType: "user", entityId: user.id });
      response.resetDelivery = emailResult.status;
      response.warning = emailResult.status === "skipped" ? emailResult.reason : undefined;
      response.debugResetUrl = emailResult.debugResetUrl;
    }

    return NextResponse.json(response);
  } catch (error) {
    return apiError("Password reset request failed", 400, error instanceof Error ? error.message : error);
  }
}
