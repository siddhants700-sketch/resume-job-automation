import type { getAutopilotPlan } from "@/lib/autopilot";

type Plan = Awaited<ReturnType<typeof getAutopilotPlan>>;
type PlanItem = Plan["items"][number];

type RunnerInput = {
  user: {
    id: string;
    email: string;
    full_name: string;
  };
  authorization: string;
  items: PlanItem[];
  applicationIds: string[];
  connectedWorkflows: Plan["runner"]["connectedWorkflows"];
};

export type RunnerResult =
  | { status: "queued"; message: string; runId?: string }
  | { status: "skipped"; message: string }
  | { status: "failed"; message: string };

function runnerCallbackUrl() {
  if (process.env.AUTOPILOT_RUNNER_CALLBACK_URL) return process.env.AUTOPILOT_RUNNER_CALLBACK_URL;
  const appUrl = process.env.APP_URL?.replace(/\/+$/, "");
  return appUrl ? `${appUrl}/api/autopilot/runner-callback` : undefined;
}

export async function sendAutopilotBatchToRunner(input: RunnerInput): Promise<RunnerResult> {
  const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
  if (!runnerUrl) return { status: "skipped", message: "Automation runner is not configured yet." };

  try {
    const response = await fetch(runnerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.AUTOPILOT_RUNNER_TOKEN ? { Authorization: `Bearer ${process.env.AUTOPILOT_RUNNER_TOKEN}` } : {})
      },
      body: JSON.stringify({
        user: input.user,
        authorization: input.authorization,
        connectedWorkflows: input.connectedWorkflows,
        applicationIds: input.applicationIds,
        callbackUrl: runnerCallbackUrl(),
        unknownQuestionPolicy: "best_effort_then_email_user",
        portals: ["linkedin", "indeed", "workday", "greenhouse", "lever", "company_portal"],
        jobs: input.items.map((item, index) => ({
          id: item.id,
          applicationId: input.applicationIds[index],
          title: item.title,
          company: item.company,
          location: item.location,
          method: item.method,
          url: item.url,
          resumeId: item.resumeId,
          score: item.score,
          fallbackAnswers: item.fallbackAnswers,
          cautions: item.cautions
        }))
      })
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      return { status: "failed", message: `Automation runner rejected the batch. ${details}`.trim() };
    }
    const data = (await response.json().catch(() => ({}))) as { runId?: string; message?: string };
    return { status: "queued", runId: data.runId, message: data.message || "Batch sent to automation runner." };
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : "Automation runner failed." };
  }
}
