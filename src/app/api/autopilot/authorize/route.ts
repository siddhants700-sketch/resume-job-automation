import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { sendAutopilotBatchToRunner } from "@/lib/autopilot-runner";
import { getAutopilotPlan } from "@/lib/autopilot";
import { ensureJobListingColumns } from "@/lib/schema-guard";
import { logAudit } from "@/lib/audit";
import { selectBatchItems } from "@/lib/autopilot-policy";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    await ensureJobListingColumns();
    const body = await parseJson<{ authorization?: string; jobIds?: string[]; runnerMode?: string }>(request);
    const authorization = body.authorization?.trim() ?? "";
    if (authorization.length < 20) return apiError("Type a clear batch authorization before starting autopilot.", 400);

    const requestedJobIds = Array.isArray(body.jobIds) ? body.jobIds.filter((id) => typeof id === "string") : undefined;
    const plan = await getAutopilotPlan(auth.user.id, requestedJobIds);
    const attemptable = selectBatchItems(plan.items, plan.rules, requestedJobIds);
    if (!attemptable.length) return apiError("No selected jobs match your saved job-type filters and required profile details. Review Step 2 and your profile.", 422);
    const localCompanionRunId = body.runnerMode === "local_companion" ? `companion-${randomUUID()}` : undefined;

    const attemptableIds = attemptable.map((item) => item.id);
    const [submittedApplications, appliedJobs] = await Promise.all([
      prisma.application.findMany({
        where: {
          user_id: auth.user.id,
          job_listing_id: { in: attemptableIds },
          application_status: "submitted"
        },
        include: { job_listing: { select: { id: true, job_title: true, company_name: true } } }
      }),
      prisma.jobListing.findMany({
        where: {
          user_id: auth.user.id,
          id: { in: attemptableIds },
          status: "applied"
        },
        select: { id: true, job_title: true, company_name: true }
      })
    ]);
    const alreadyApplied = new Map<string, string>();
    submittedApplications.forEach((application) => {
      alreadyApplied.set(application.job_listing.id, `${application.job_listing.job_title} at ${application.job_listing.company_name}`);
    });
    appliedJobs.forEach((job) => {
      alreadyApplied.set(job.id, `${job.job_title} at ${job.company_name}`);
    });
    if (alreadyApplied.size) {
      return apiError(`Already applied to: ${Array.from(alreadyApplied.values()).join(", ")}. CareerPilot will not submit the same job twice.`, 409);
    }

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
          application_status: item.blockers.length ? ("needs_user_info" as const) : ("ready_for_review" as const),
          application_method: item.method,
          notes: [
            item.supportMessage,
            "Batch approved. CareerPilot can attempt this job and pause when user input is needed.",
            localCompanionRunId ? `Local companion run: ${localCompanionRunId}` : null
          ].filter(Boolean).join("\n")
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
          data: { status: item.blockers.length ? "draft" : "ready_for_review", application_method: item.method }
        });
        return application.id;
      })
    );

    const runnerResult =
      body.runnerMode === "local_companion"
        ? {
            status: "skipped" as const,
            runId: localCompanionRunId,
            message: "Batch is approved and starting the CareerPilot Chrome companion on this computer."
          }
        : await sendAutopilotBatchToRunner({
            user: {
              id: auth.user.id,
              email: auth.user.email,
              full_name: auth.user.full_name
            },
            authorization,
            items: attemptable,
            applicationIds: preparedApplications,
            connectedWorkflows: plan.runner.connectedWorkflows
          });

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
        applicationIds: preparedApplications,
        runner: runnerResult
      }
    });

    return ok({
      message: runnerResult.status === "queued" ? `Batch approved. ${attemptable.length} job${attemptable.length === 1 ? "" : "s"} sent to CareerPilot automation.` : `Batch approved. ${attemptable.length} job${attemptable.length === 1 ? "" : "s"} are prepared. ${runnerResult.message}`,
      attemptableJobs: attemptable.length,
      needsSetupJobs: plan.totals.needsSetup,
      preparedApplications: preparedApplications.length,
      runner: runnerResult
    });
  } catch (error) {
    return apiError("Could not authorize autopilot batch", 400, error instanceof Error ? error.message : error);
  }
}
