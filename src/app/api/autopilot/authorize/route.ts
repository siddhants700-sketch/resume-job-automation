import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { getAutopilotPlan } from "@/lib/autopilot";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<{ authorization?: string }>(request);
    const authorization = body.authorization?.trim() ?? "";
    if (authorization.length < 20) return apiError("Type a clear batch authorization before starting autopilot.", 400);

    const plan = await getAutopilotPlan(auth.user.id);
    const attemptable = plan.items.filter((item) => item.status === "ready_for_overnight" || item.status === "attempt_with_pause_rules");

    await logAudit({
      userId: auth.user.id,
      action: "autopilot.batch.authorized",
      entityType: "autopilot",
      entityId: auth.user.id,
      metadata: {
        authorization,
        rules: plan.rules,
        counts: plan.totals,
        jobIds: attemptable.map((item) => item.id)
      }
    });

    return ok({
      message: `Autopilot batch authorized for ${attemptable.length} attemptable job${attemptable.length === 1 ? "" : "s"}.`,
      attemptableJobs: attemptable.length,
      needsSetupJobs: plan.totals.needsSetup
    });
  } catch (error) {
    return apiError("Could not authorize autopilot batch", 400, error instanceof Error ? error.message : error);
  }
}
