import type { getAutopilotPlan } from "@/lib/autopilot";
import { extractLinkedInJobId, isLinkedInJobUrl } from "@/lib/linkedin-apply.mjs";
import { countryFromLocation } from "@/lib/locations";
import { generatePortalPassword, getOrCreatePortalCredentials } from "@/lib/portal-credentials";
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

type RunnerApplicationInput = {
  id: string;
  generated_resume_id: string | null;
  application_method: PlanItem["method"];
  job_listing: {
    id: string;
    job_title: string;
    company_name: string;
    location: string | null;
    description: string;
    job_url: string;
    external_apply_url?: string | null;
    estimated_match_score: number;
  };
};

export type RunnerResult =
  | { status: "queued"; message: string; runId?: string }
  | { status: "skipped"; message: string; runId?: string }
  | { status: "failed"; message: string };

function runnerCallbackUrl() {
  if (process.env.AUTOPILOT_RUNNER_CALLBACK_URL) return process.env.AUTOPILOT_RUNNER_CALLBACK_URL;
  const appUrl = process.env.APP_URL?.replace(/\/+$/, "");
  return appUrl ? `${appUrl}/api/autopilot/runner-callback` : undefined;
}

function runnerCallbackToken() {
  return process.env.CAREERPILOT_CALLBACK_TOKEN || process.env.AUTOPILOT_RUNNER_TOKEN || "";
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" ")
  };
}

function inferCountry(location: string | null | undefined, phone: string | null | undefined) {
  const country = countryFromLocation(location);
  if (country) return country;
  if (/^\+1\b/.test(String(phone || "").trim())) return "United States";
  return "";
}

// Guest-API job urls come with regional hosts (sg.linkedin.com) and tracking
// params, and sometimes point at search pages. The companion's content script
// and apply-button detection expect the canonical job view page.
export function canonicalJobUrl(url: string) {
  if (!isLinkedInJobUrl(url)) return url;
  const jobId = extractLinkedInJobId(url);
  return jobId ? `https://www.linkedin.com/jobs/view/${jobId}/` : url;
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

export async function resumePayload(userId: string, resumeId: string | null, includePdf = true) {
  if (!resumeId) return null;
  const resume = await prisma.generatedResume.findFirst({ where: { id: resumeId, user_id: userId } });
  if (!resume) return null;
  const content = resume.resume_content_json as unknown as ResumeContent;
  return {
    id: resume.id,
    title: resume.resume_title,
    fileName: `${safeFileName(resume.resume_title) || "careerpilot-resume"}.pdf`,
    mimeType: "application/pdf",
    downloadPath: `/api/resume/${resume.id}/download`,
    contact: content.contact,
    currentEmployer: content.workExperience[0]?.company_name ?? "",
    currentTitle: content.workExperience[0]?.job_title ?? "",
    education: content.education.map((entry) => ({
      degree: entry.degree,
      school: entry.school_name,
      field: entry.field_of_study ?? ""
    })),
    pdfBase64: includePdf ? Buffer.from(renderResumePdfBuffer(content)).toString("base64") : ""
  };
}

export async function buildRunnerContext(user: { id: string; email: string; full_name: string }) {
  const profile = await getProfileBundle(user.id);
  const connectedAccounts = connectedAccountPayload(profile?.profile?.reusable_answers);
  let portalCredentials: { email: string; password: string };
  try {
    const created = await getOrCreatePortalCredentials(user);
    portalCredentials = { email: created.email, password: created.password };
  } catch (error) {
    console.warn("portal_credentials.unavailable", error instanceof Error ? error.message : error);
    portalCredentials = { email: user.email, password: generatePortalPassword() };
  }
  const names = splitName(user.full_name);
  const currentExperience = profile?.workExperience.find((experience) => experience.is_current) ?? profile?.workExperience[0];
  const reusable = profile?.profile?.reusable_answers && typeof profile.profile.reusable_answers === "object" && !Array.isArray(profile.profile.reusable_answers)
    ? profile.profile.reusable_answers as Record<string, unknown>
    : {};
  const preferredLanguage = typeof reusable.preferredLanguage === "string" && reusable.preferredLanguage.trim()
    ? reusable.preferredLanguage.trim()
    : "English";
  const education = profile?.education.map((entry) => ({
    degree: entry.degree,
    school: entry.school_name,
    field: entry.field_of_study ?? ""
  })) ?? [];
  const highestEducation = education[0]
    ? [education[0].degree, education[0].field ? `in ${education[0].field}` : ""].filter(Boolean).join(" ")
    : "";
  const applicationDefaults =
    typeof reusable.applicationDefaults === "object" && reusable.applicationDefaults && !Array.isArray(reusable.applicationDefaults)
      ? reusable.applicationDefaults as Record<string, unknown>
      : {};
  return {
    profile,
    connectedAccounts,
    portalCredentials,
    applicant: {
      fullName: user.full_name,
      firstName: names.firstName,
      lastName: names.lastName,
      email: user.email,
      phone: profile?.profile?.phone ?? "",
      location: profile?.profile?.location ?? "",
      country: inferCountry(profile?.profile?.location, profile?.profile?.phone),
      currentTitle: profile?.profile?.current_title ?? currentExperience?.job_title ?? profile?.profile?.desired_title ?? profile?.profile?.profession ?? "",
      currentEmployer: currentExperience?.company_name ?? "",
      employmentCompanies: profile?.workExperience.map((experience) => experience.company_name).filter(Boolean) ?? [],
      education,
      highestEducation,
      preferredLanguage,
      linkedinUrl: profile?.profile?.linkedin_url ?? "",
      portfolioUrl: profile?.profile?.portfolio_url ?? "",
      githubUrl: profile?.profile?.github_url ?? "",
      workAuthorization: profile?.profile?.work_authorization ?? "",
      visaStatus: profile?.profile?.visa_status ?? "",
      defaultMissingLegalYes: applicationDefaults.defaultMissingLegalYes === true,
      yearsOfExperience: profile?.profile?.years_of_experience ?? 0,
      openToRelocation: profile?.profile?.open_to_relocation ?? null,
      expectedSalary: profile?.profile?.expected_salary ?? "",
      noticePeriod: profile?.profile?.notice_period ?? ""
    }
  };
}

export async function buildRunnerJobsFromPlan(input: RunnerInput) {
  const context = await buildRunnerContext(input.user);
  return Promise.all(
    input.items.map(async (item, index) => ({
      id: item.id,
      applicationId: input.applicationIds[index],
      title: item.title,
      company: item.company,
      location: item.location,
      description: item.description,
      method: item.method,
      url: canonicalJobUrl(item.url),
      externalApplyUrl: item.externalApplyUrl ?? null,
      resumeId: item.resumeId,
      resume: await resumePayload(input.user.id, item.resumeId),
      applicant: context.applicant,
      connectedAccounts: context.connectedAccounts,
      portalCredentials: context.portalCredentials,
      portalAccountPassword: context.portalCredentials.password,
      score: item.score,
      fallbackAnswers: item.fallbackAnswers,
      unknownQuestionFallback: item.fallbackAnswers[0]?.value ?? "*",
      cautions: item.cautions
    }))
  );
}

export async function buildRunnerJobsFromApplications(
  user: { id: string; email: string; full_name: string },
  applications: RunnerApplicationInput[],
  options: { includeResumePdf?: boolean } = {}
) {
  const includeResumePdf = options.includeResumePdf ?? true;
  const context = await buildRunnerContext(user);
  return Promise.all(
    applications.map(async (application) => ({
      id: application.job_listing.id,
      applicationId: application.id,
      title: application.job_listing.job_title,
      company: application.job_listing.company_name,
      location: application.job_listing.location,
      description: application.job_listing.description,
      method: application.application_method,
      url: canonicalJobUrl(application.job_listing.job_url),
      externalApplyUrl: application.job_listing.external_apply_url ?? null,
      resumeId: application.generated_resume_id,
      resume: await resumePayload(user.id, application.generated_resume_id, includeResumePdf),
      applicant: context.applicant,
      connectedAccounts: context.connectedAccounts,
      portalCredentials: context.portalCredentials,
      portalAccountPassword: context.portalCredentials.password,
      score: application.job_listing.estimated_match_score,
      fallbackAnswers: [],
      unknownQuestionFallback: "*",
      cautions: []
    }))
  );
}

export async function sendAutopilotBatchToRunner(input: RunnerInput): Promise<RunnerResult> {
  const runnerUrl = process.env.AUTOPILOT_RUNNER_URL;
  if (!runnerUrl) return { status: "skipped", message: "Automation runner is not configured yet." };

  try {
    const jobs = await buildRunnerJobsFromPlan(input);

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
        callbackToken: runnerCallbackToken(),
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
