import { defaultAutopilotRules, type AutopilotRules } from "@/lib/autopilot";
import { prisma } from "@/lib/prisma";

function currentRules(value: unknown): AutopilotRules {
  const reusable = typeof value === "object" && value ? (value as { autopilot?: Partial<AutopilotRules> }) : {};
  return { ...defaultAutopilotRules, ...(reusable.autopilot ?? {}) };
}

export async function getSetupStatus(userId: string) {
  const profile = await prisma.userProfile.findUnique({
    where: { user_id: userId },
    select: { reusable_answers: true }
  });
  const rules = currentRules(profile?.reusable_answers);
  const linkedInConnected = Boolean(rules.connectedAccounts?.linkedin?.status === "connected" || rules.linkedInAccessConfirmed);
  const googleConnected = Boolean(rules.connectedAccounts?.google?.status === "connected");
  return {
    linkedInConnected,
    googleConnected
  };
}

