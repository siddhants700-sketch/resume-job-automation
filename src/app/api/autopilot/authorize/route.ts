import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { getAutopilotPlan } from "@/lib/autopilot";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<{ authorization?: string }>(request);
    const authorization = body.authorization?.trim() ?? "";
    if (authorization.length < 20) return apiError("Type a clear batch authorization before starting autopilot.", 400);

    const plan = await getAutopilotPlan(auth.user.id);
    const attemptable = plan.items.filter((item) => item.status === "ready_for_overnight" || item.status === "attempt_with_pause_rules");
    const savedConnectionCount = Object.values(plan.rules.connectedAccounts ?? {}).filter((account) => account?.status === "connected").length;
    const connectedAccountCount = savedConnectionCount || (plan.rules.linkedInAccessConfirmed ? 1 : 0);
    if (!connectedAccountCount) return apiError("Connect LinkedIn, Indeed, or Google before approving a batch.", 422);
    if (!attemptable.length) return apiError("No jobs are ready for this batch yet. Select jobs and generate resumes first.", 422);

    const preparedApplications = await Promise.all(
      attemptable.map(async (item) => {
        const existingApplication = await prisma.application.findFirst({
          where: {
            user_id: auth.user.id,
            job_listing_id: item.id,
            application_status: { not: "submitted" }
          },
          orderBy: { updated_at: "desc" }
        });
        const applicationData = {
          generated_resume_id: item.resumeId,
          application_status: "ready_for_review" as const,
          application_method: item.method,
          notes: [item.supportMessage, "Batch approved. CareerPilot can attempt this job and pause when user input is needed."].filter(Boolean).join("\n")
        };
        const application = existingApplication
          ? await prisma.application.update({ where: { id: existingApplication.id }, data: applicationData })
          : await prisma.application.create({
              data: {
                user_id: auth.user.id,
                job_listing_id: item.id,
                ...applicationData
              }
            });
        await prisma.jobListing.update({
          where: { id: item.id },
          data: { status: "ready_for_review", application_method: item.method }
        });
        return application.id;
      })
    );

    await logAudit({
      userId: auth.user.id,
      action: "autopilot.batch.authorized",
      entityType: "autopilot",
      entityId: auth.user.id,
      metadata: {
        authorization,
        rules: plan.rules,
        counts: plan.totals,
        jobIds: attemptable.map((item) => item.id),
        applicationIds: preparedApplications
      }
    });

    return ok({
      message: `Batch approved. ${attemptable.length} job${attemptable.length === 1 ? "" : "s"} are ready for CareerPilot to attempt.`,
      attemptableJobs: attemptable.length,
      needsSetupJobs: plan.totals.needsSetup,
      preparedApplications: preparedApplications.length
    });
  } catch (error) {
    return apiError("Could not authorize autopilot batch", 400, error instanceof Error ? error.message : error);
  }
}
