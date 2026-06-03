import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { defaultAutopilotRules, mergeAutopilotRules, type AutopilotRules } from "@/lib/autopilot";
import { prisma } from "@/lib/prisma";

function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function numberValue(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<Record<string, unknown>>(request);
    const existing = await prisma.userProfile.findUnique({ where: { user_id: auth.user.id } });
    const updates: Partial<AutopilotRules> = {
      enabled: booleanValue(body.enabled, defaultAutopilotRules.enabled),
      maxJobsPerRun: numberValue(body.maxJobsPerRun, defaultAutopilotRules.maxJobsPerRun, 1, 50),
      minAtsScore: numberValue(body.minAtsScore, defaultAutopilotRules.minAtsScore, 0, 100),
      allowEasyApply: booleanValue(body.allowEasyApply, defaultAutopilotRules.allowEasyApply),
      allowCompanyPortals: booleanValue(body.allowCompanyPortals, defaultAutopilotRules.allowCompanyPortals),
      allowGreenhouseLever: booleanValue(body.allowGreenhouseLever, defaultAutopilotRules.allowGreenhouseLever),
      allowWorkday: booleanValue(body.allowWorkday, defaultAutopilotRules.allowWorkday),
      wakeForUnknownQuestions: booleanValue(body.wakeForUnknownQuestions, defaultAutopilotRules.wakeForUnknownQuestions),
      wakeForLegalAttestations: booleanValue(body.wakeForLegalAttestations, defaultAutopilotRules.wakeForLegalAttestations),
      wakeForLoginOrCaptcha: booleanValue(body.wakeForLoginOrCaptcha, defaultAutopilotRules.wakeForLoginOrCaptcha),
      useFallbackForNonSensitiveUnknowns: booleanValue(body.useFallbackForNonSensitiveUnknowns, defaultAutopilotRules.useFallbackForNonSensitiveUnknowns),
      nonSensitiveFallbackValue: typeof body.nonSensitiveFallbackValue === "string" ? body.nonSensitiveFallbackValue.trim().slice(0, 12) || "*" : defaultAutopilotRules.nonSensitiveFallbackValue,
      linkedInAccessConfirmed: booleanValue(body.linkedInAccessConfirmed, defaultAutopilotRules.linkedInAccessConfirmed),
      workdayApprovalConfirmed: booleanValue(body.workdayApprovalConfirmed, defaultAutopilotRules.workdayApprovalConfirmed),
      requirePerJobPermissionForOtherPortals: booleanValue(body.requirePerJobPermissionForOtherPortals, defaultAutopilotRules.requirePerJobPermissionForOtherPortals),
      localBrowserPort: numberValue(body.localBrowserPort, defaultAutopilotRules.localBrowserPort, 1024, 65535),
      batchAuthorizationText: typeof body.batchAuthorizationText === "string" ? body.batchAuthorizationText.trim().slice(0, 1000) : ""
    };

    const reusableAnswers = mergeAutopilotRules(existing?.reusable_answers, updates) as Prisma.InputJsonObject;
    const profile = await prisma.userProfile.upsert({
      where: { user_id: auth.user.id },
      update: { reusable_answers: reusableAnswers },
      create: {
        user_id: auth.user.id,
        reusable_answers: reusableAnswers
      }
    });

    return ok({ profile });
  } catch (error) {
    return apiError("Could not save autopilot settings", 400, error instanceof Error ? error.message : error);
  }
}
