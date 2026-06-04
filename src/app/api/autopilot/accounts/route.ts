import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { defaultAutopilotRules, mergeAutopilotRules, type AutopilotRules, type ConnectedAccountProvider } from "@/lib/autopilot";
import { prisma } from "@/lib/prisma";

const providerLabels: Record<ConnectedAccountProvider, string> = {
  linkedin: "LinkedIn",
  indeed: "Indeed",
  google: "Google"
};

function providerValue(value: unknown): ConnectedAccountProvider | null {
  if (value === "linkedin" || value === "indeed" || value === "google") return value;
  return null;
}

function currentRules(value: unknown): AutopilotRules {
  const reusable = typeof value === "object" && value ? (value as { autopilot?: Partial<AutopilotRules> }) : {};
  return { ...defaultAutopilotRules, ...(reusable.autopilot ?? {}) };
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<{ provider?: string; action?: string }>(request);
    const provider = providerValue(body.provider);
    if (!provider) return apiError("Choose LinkedIn, Indeed, or Google.", 400);
    const action = body.action === "disconnect" ? "disconnect" : "connect";

    const existing = await prisma.userProfile.findUnique({ where: { user_id: auth.user.id } });
    const rules = currentRules(existing?.reusable_answers);
    const connectedAccounts = { ...(rules.connectedAccounts ?? {}) };

    if (action === "connect") {
      connectedAccounts[provider] = {
        provider,
        label: providerLabels[provider],
        status: "connected",
        connectedAt: new Date().toISOString(),
        method: "user_signed_in"
      };
    } else {
      delete connectedAccounts[provider];
    }

    const linkedInAccessConfirmed = Boolean(connectedAccounts.linkedin || connectedAccounts.indeed);
    const reusableAnswers = mergeAutopilotRules(existing?.reusable_answers, {
      connectedAccounts,
      linkedInAccessConfirmed
    }) as Prisma.InputJsonObject;

    await prisma.userProfile.upsert({
      where: { user_id: auth.user.id },
      update: { reusable_answers: reusableAnswers },
      create: {
        user_id: auth.user.id,
        reusable_answers: reusableAnswers
      }
    });

    await logAudit({
      userId: auth.user.id,
      action: action === "connect" ? "autopilot.account.connected" : "autopilot.account.disconnected",
      entityType: "autopilot_account",
      entityId: provider,
      metadata: { provider }
    });

    return ok({
      message: action === "connect" ? `${providerLabels[provider]} connected.` : `${providerLabels[provider]} disconnected.`,
      connectedAccounts
    });
  } catch (error) {
    return apiError("Could not update connected account", 400, error instanceof Error ? error.message : error);
  }
}
