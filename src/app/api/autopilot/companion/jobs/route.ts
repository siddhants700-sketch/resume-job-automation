import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { type Prisma } from "@prisma/client";
import { apiError, ok } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { buildRunnerJobsFromApplications } from "@/lib/autopilot-runner";
import { ensureJobListingColumns } from "@/lib/schema-guard";
import { storedRules } from "@/lib/autopilot";
import { batchLimit, classifiedMethod, methodAllowed } from "@/lib/autopilot-policy";
import { resolveApplicationMethod } from "@/lib/application";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function callbackUrl(request: NextRequest) {
  const appUrl = new URL(request.url).origin.replace(/\/+$/, "");
  return `${appUrl}/api/autopilot/runner-callback`;
}

function appendNote(existing: string | null, message: string) {
  return [existing, `[Companion ${new Date().toISOString()}] ${message}`].filter(Boolean).join("\n");
}

export async function GET(request: NextRequest) {
  const token = bearerToken(request.headers.get("authorization"));
  const payload = await readCompanionToken(token);
  if (!payload) return apiError("Unauthorized companion request.", 401);

  try {
    await ensureJobListingColumns();
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, full_name: true, role: true, is_active: true }
    });
    if (!user?.is_active) return apiError("Companion user is inactive.", 401);

    const profile = await prisma.userProfile.findUnique({ where: { user_id: user.id }, select: { reusable_answers: true } });
    const rules = storedRules(profile?.reusable_answers);
    const limit = Math.min(rules.maxJobsPerRun, batchLimit(request.nextUrl.searchParams.get("limit"), rules.maxJobsPerRun));
    const requestedRunId = request.nextUrl.searchParams.get("runId")?.trim() ?? "";
    const runId = requestedRunId || `local-${randomUUID()}`;
    const candidates = await prisma.application.findMany({
      where: {
        user_id: user.id,
        application_status: "ready_for_review",
        notes: requestedRunId ? { contains: `Local companion run: ${requestedRunId}` } : { contains: "Local companion run:" },
        job_listing: {
          status: { in: ["selected", "resume_generated", "ready_for_review", "draft", "failed"] }
        }
      },
      orderBy: [{ updated_at: "asc" }],
      take: 500,
      include: {
        job_listing: {
          select: {
            id: true,
            source: true,
            job_title: true,
            company_name: true,
            location: true,
            description: true,
            job_url: true,
            external_apply_url: true,
            estimated_match_score: true
          }
        }
      }
    });

    const applications = candidates.filter((application) => methodAllowed(classifiedMethod(resolveApplicationMethod(application.application_method, application.job_listing.source, application.job_listing.job_url), application.job_listing.external_apply_url), rules)).slice(0, limit);

    if (!applications.length) {
      return ok({
        runId,
        jobCount: 0,
        jobs: [],
        callbackUrl: callbackUrl(request),
        pollAfterMs: 8000,
        message: "No approved jobs are waiting for the CareerPilot Chrome companion."
      });
    }

    await prisma.$transaction(
      applications.map((application) =>
        prisma.application.update({
          where: { id: application.id },
          data: {
            application_status: "draft",
            notes: appendNote(application.notes, `Pulled by CareerPilot Chrome companion for run ${runId}.`)
          }
        })
      )
    );

    // Keep the response below serverless body limits: with bigger batches the
    // extension downloads each resume PDF itself instead of inlining base64.
    const includeResumePdf = applications.length <= 3;
    const jobs = await buildRunnerJobsFromApplications(user, applications, { includeResumePdf });
    return ok({
      runId,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name
      },
      jobCount: jobs.length,
      jobs: jobs as Prisma.InputJsonValue,
      callbackUrl: callbackUrl(request),
      callbackAuthorization: "companion_token",
      pollAfterMs: 3000
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error.";
    console.error("companion_jobs.failed", message);
    return apiError(`CareerPilot could not prepare the approved jobs: ${message}`, 500);
  }
}
