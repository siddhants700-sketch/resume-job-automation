import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";

export async function GET(request: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
  if (!runnerUrl) return ok({ status: "skipped", message: "Automation runner is not configured yet.", results: [] });

  try {
    const { runId } = await params;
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
