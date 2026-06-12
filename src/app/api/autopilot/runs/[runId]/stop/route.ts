import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

function isLocalCompanionRun(runId: string) {
  return runId.startsWith("companion-") || runId.startsWith("chrome-");
}

function appendNote(existing: string | null, message: string) {
  return [existing, `[Companion ${new Date().toISOString()}] ${message}`].filter(Boolean).join("\n");
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const { runId } = await params;

    if (isLocalCompanionRun(runId)) {
      const applications = await prisma.application.findMany({
        where: {
          user_id: auth.user.id,
          application_status: { in: ["draft", "ready_for_review"] },
          notes: { contains: `Local companion run: ${runId}` },
          job_listing: { status: { notIn: ["saved", "applied"] } }
        },
        select: { id: true, job_listing_id: true, notes: true }
      });
      const stoppedMessage = `Batch stopped for run ${runId}.`;
      await prisma.$transaction([
        ...applications.map((application) => prisma.application.update({
          where: { id: application.id },
          data: {
            application_status: "ready_for_review",
            notes: appendNote(application.notes, stoppedMessage)
          }
        })),
        ...applications.map((application) => prisma.jobListing.updateMany({
          where: { id: application.job_listing_id, user_id: auth.user.id, status: { not: "applied" } },
          data: { status: "selected" }
        }))
      ]);
      return ok({
        status: "stopped",
        runId,
        restoredJobs: applications.length,
        message: "Stop request sent to the CareerPilot Chrome companion on this computer."
      });
    }

    const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
    if (!runnerUrl) {
      return ok({
        status: "stopped",
        runId,
        message: "No remote automation runner is configured."
      });
    }

    const url = new URL(runnerUrl);
    url.pathname = `/runs/${encodeURIComponent(runId)}/stop`;
    url.search = "";

    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...(process.env.AUTOPILOT_RUNNER_TOKEN ? { Authorization: `Bearer ${process.env.AUTOPILOT_RUNNER_TOKEN}` } : {})
      },
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return apiError(data.error ?? "Could not stop automation run.", response.status);
    return ok(data);
  } catch (error) {
    return apiError("Could not stop automation run.", 400, error instanceof Error ? error.message : error);
  }
}
