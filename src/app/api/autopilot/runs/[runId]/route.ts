import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

function isLocalCompanionRun(runId: string) {
  return runId.startsWith("companion-") || runId.startsWith("chrome-");
}

async function localCompanionRun(userId: string, runId: string) {
  const applications = await prisma.application.findMany({
    where: {
      user_id: userId,
      notes: { contains: runId }
    },
    orderBy: { updated_at: "asc" },
    include: {
      job_listing: {
        select: {
          id: true,
          job_title: true,
          company_name: true,
          job_url: true,
          status: true
        }
      }
    }
  });

  const finalStatuses = new Set(["submitted", "failed", "needs_user_info"]);
  const stopped = applications.some((application) => application.notes?.includes(`Batch stopped for run ${runId}.`));
  const lastNote = (notes: string | null) => {
    const line = notes?.split("\n").map((item) => item.trim()).filter(Boolean).pop() ?? "";
    return line.replace(/^\[(?:Runner|Companion) [^\]]+\]\s*/, "");
  };
  const results = applications
    .filter((application) => application.job_listing.status === "saved" || finalStatuses.has(application.application_status))
    .map((application) => ({
      applicationId: application.id,
      jobId: application.job_listing_id,
      title: application.job_listing.job_title,
      company: application.job_listing.company_name,
      url: application.job_listing.job_url,
      status: application.job_listing.status === "saved" ? "removed" : application.application_status,
      message: application.job_listing.status === "saved" ? "Removed from the Autopilot queue." : lastNote(application.notes) || application.application_status,
      confirmationNumber: application.confirmation_number
    }));
  const total = applications.length;
  const status = stopped ? "stopped" : total > 0 && results.length >= total ? "complete" : "running";
  const latestResult = results.at(-1);
  const message = status === "stopped"
    ? "Batch stopped. Jobs that had not started remain in the queue."
    : status === "complete"
    ? latestResult?.message || "Batch finished."
    : results.length
      ? `${results.length} of ${total} selected jobs checked. CareerPilot is continuing the approved queue.`
      : total
        ? "CareerPilot is opening the first selected job in Chrome."
        : "Waiting for the CareerPilot Chrome companion to pull approved jobs.";
  return ok({
    runId,
    source: "local_companion",
    status,
    total,
    results,
    message
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const { runId } = await params;
    if (isLocalCompanionRun(runId)) return localCompanionRun(auth.user.id, runId);

    const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
    if (!runnerUrl) return ok({ status: "skipped", message: "Automation runner is not configured yet.", results: [] });

    const url = new URL(runnerUrl);
    url.pathname = `/runs/${encodeURIComponent(runId)}`;
    url.search = "";

    const response = await fetch(url, {
      headers: {
        ...(process.env.AUTOPILOT_RUNNER_TOKEN ? { Authorization: `Bearer ${process.env.AUTOPILOT_RUNNER_TOKEN}` } : {})
      },
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return apiError(data.error ?? "Could not read automation run.", response.status);
    return ok(data);
  } catch (error) {
    return apiError("Could not read automation run.", 400, error instanceof Error ? error.message : error);
  }
}
