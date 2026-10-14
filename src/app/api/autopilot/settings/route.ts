import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { storedRules, mergeAutopilotRules, type AutopilotRules } from "@/lib/autopilot";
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
    const current = storedRules(existing?.reusable_answers);
    const updates: Partial<AutopilotRules> = {
      maxJobsPerRun: numberValue(body.maxJobsPerRun, current.maxJobsPerRun, 1, 50),
      allowEasyApply: booleanValue(body.allowEasyApply, current.allowEasyApply),
      allowCompanyPortals: booleanValue(body.allowCompanyPortals, current.allowCompanyPortals),
      allowGreenhouseLever: booleanValue(body.allowGreenhouseLever, current.allowGreenhouseLever),
      allowWorkday: booleanValue(body.allowWorkday, current.allowWorkday)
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
