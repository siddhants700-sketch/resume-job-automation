import type { getAutopilotPlan } from "@/lib/autopilot";
import { prisma } from "@/lib/prisma";
import { getProfileBundle } from "@/lib/profile";
import { renderResumePdfBuffer, type ResumeContent } from "@/lib/resume";
import type { ConnectedAccount, ConnectedAccountProvider } from "@/lib/autopilot";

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

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" ")
  };
}

function safeFileName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

function connectedAccountPayload(reusableAnswers: unknown) {
  const reusable = typeof reusableAnswers === "object" && reusableAnswers ? (reusableAnswers as { autopilot?: { connectedAccounts?: unknown } }) : {};
  const accounts = typeof reusable.autopilot?.connectedAccounts === "object" && reusable.autopilot.connectedAccounts ? reusable.autopilot.connectedAccounts as Partial<Record<ConnectedAccountProvider, ConnectedAccount>> : {};
  return Object.fromEntries(
    Object.entries(accounts)
      .filter((entry): entry is [ConnectedAccountProvider, ConnectedAccount] => {
        const [provider, account] = entry;
        return (provider === "linkedin" || provider === "google") && typeof account === "object" && Boolean(account) && (account as ConnectedAccount).status === "connected";
      })
      .map(([provider, account]) => [
        provider,
        {
          provider,
          label: account.label,
          status: account.status,
          method: account.method,
          email: account.email,
          displayName: account.displayName,
          scopes: account.scopes,
          connectedAt: account.connectedAt,
          expiresAt: account.expiresAt
        }
      ])
  );
}

async function resumePayload(userId: string, resumeId: string | null) {
  if (!resumeId) return null;
  const resume = await prisma.generatedResume.findFirst({ where: { id: resumeId, user_id: userId } });
  if (!resume) return null;
  const content = resume.resume_content_json as unknown as ResumeContent;
  const pdf = renderResumePdfBuffer(content);
  return {
    id: resume.id,
    title: resume.resume_title,
    fileName: `${safeFileName(resume.resume_title) || "careerpilot-resume"}.pdf`,
    mimeType: "application/pdf",
    pdfBase64: Buffer.from(pdf).toString("base64")
  };
}

export async function sendAutopilotBatchToRunner(input: RunnerInput): Promise<RunnerResult> {
  const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
  if (!runnerUrl) return { status: "skipped", message: "Automation runner is not configured yet." };

  try {
    const profile = await getProfileBundle(input.user.id);
    const connectedAccounts = connectedAccountPayload(profile?.profile?.reusable_answers);
    const names = splitName(input.user.full_name);
    const applicant = {
      fullName: input.user.full_name,
      firstName: names.firstName,
      lastName: names.lastName,
      email: input.user.email,
      phone: profile?.profile?.phone ?? "",
      location: profile?.profile?.location ?? "",
      currentTitle: profile?.profile?.current_title ?? profile?.profile?.desired_title ?? profile?.profile?.profession ?? "",
      linkedinUrl: profile?.profile?.linkedin_url ?? "",
      portfolioUrl: profile?.profile?.portfolio_url ?? "",
      githubUrl: profile?.profile?.github_url ?? "",
      workAuthorization: profile?.profile?.work_authorization ?? "",
      visaStatus: profile?.profile?.visa_status ?? "",
      expectedSalary: profile?.profile?.expected_salary ?? "",
      noticePeriod: profile?.profile?.notice_period ?? ""
    };
    const jobs = await Promise.all(
      input.items.map(async (item, index) => ({
        id: item.id,
        applicationId: input.applicationIds[index],
        title: item.title,
        company: item.company,
        location: item.location,
        method: item.method,
        url: item.url,
        resumeId: item.resumeId,
        resume: await resumePayload(input.user.id, item.resumeId),
        applicant,
        connectedAccounts,
        score: item.score,
        fallbackAnswers: item.fallbackAnswers,
        unknownQuestionFallback: item.fallbackAnswers[0]?.value ?? "*",
        cautions: item.cautions
      }))
    );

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
        portals: ["linkedin", "workday", "greenhouse", "lever", "company_portal"],
        jobs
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
