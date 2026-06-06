import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";

function isLocalCompanionRun(runId: string) {
  return runId.startsWith("companion-") || runId.startsWith("chrome-");
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const { runId } = await params;

    if (isLocalCompanionRun(runId)) {
      return ok({
        status: "stopped",
        runId,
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
