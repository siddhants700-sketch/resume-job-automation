import { type ApplicationMethod } from "@prisma/client";
import { applicationSupportMessage, detectApplicationMethod, findMissingApplicationFields } from "@/lib/application";
import { getProfileBundle } from "@/lib/profile";
import { prisma } from "@/lib/prisma";

export type ConnectedAccountProvider = "linkedin" | "indeed" | "google";

export type ConnectedAccount = {
  provider: ConnectedAccountProvider;
  label: string;
  status: "connected";
  connectedAt: string;
  method: "oauth" | "user_signed_in";
  email?: string;
  displayName?: string;
  avatarUrl?: string;
  scopes?: string[];
  expiresAt?: string;
  encryptedTokenSet?: string;
};

export type AutopilotRules = {
  enabled: boolean;
  maxJobsPerRun: number;
  minAtsScore: number;
  allowEasyApply: boolean;
  allowCompanyPortals: boolean;
  allowGreenhouseLever: boolean;
  allowWorkday: boolean;
  wakeForUnknownQuestions: boolean;
  wakeForLegalAttestations: boolean;
  wakeForLoginOrCaptcha: boolean;
  useFallbackForNonSensitiveUnknowns: boolean;
  nonSensitiveFallbackValue: string;
  linkedInAccessConfirmed: boolean;
  workdayApprovalConfirmed: boolean;
  requirePerJobPermissionForOtherPortals: boolean;
  connectedAccounts: Partial<Record<ConnectedAccountProvider, ConnectedAccount>>;
  localBrowserPort: number;
  batchAuthorizationText?: string;
};

export const defaultAutopilotRules: AutopilotRules = {
  enabled: false,
  maxJobsPerRun: 25,
  minAtsScore: 75,
  allowEasyApply: true,
  allowCompanyPortals: true,
  allowGreenhouseLever: true,
  allowWorkday: true,
  wakeForUnknownQuestions: true,
  wakeForLegalAttestations: true,
  wakeForLoginOrCaptcha: true,
  useFallbackForNonSensitiveUnknowns: true,
  nonSensitiveFallbackValue: "*",
  linkedInAccessConfirmed: false,
  workdayApprovalConfirmed: true,
  requirePerJobPermissionForOtherPortals: false,
  connectedAccounts: {},
  localBrowserPort: 9222,
  batchAuthorizationText: ""
};

type StoredReusableAnswers = {
  autopilot?: Partial<AutopilotRules>;
};

function storedRules(value: unknown): AutopilotRules {
  const reusable = typeof value === "object" && value ? (value as StoredReusableAnswers) : {};
  return { ...defaultAutopilotRules, ...(reusable.autopilot ?? {}) };
}

function methodAllowed(method: ApplicationMethod, rules: AutopilotRules) {
  if (method === "easy_apply") return rules.allowEasyApply;
  if (method === "greenhouse" || method === "lever") return rules.allowGreenhouseLever;
  if (method === "workday") return rules.allowWorkday;
  if (method === "company_portal" || method === "manual") return rules.allowCompanyPortals;
  return false;
}

function portalCautions(method: ApplicationMethod) {
  if (method === "workday") return ["Workday flow can run through the connected browser; it still pauses for login, OTP, CAPTCHA, legal attestations, and unknown required fields."];
  if (method === "easy_apply") return ["Easy Apply uses the user's connected browser session and can still pause for CAPTCHA, OTP, or final portal confirmation."];
  if (method === "manual") return ["Manual/company pages may vary; CareerPilot should stop on unknown questions."];
  return [];
}

function needsPerJobPortalPermission(method: ApplicationMethod) {
  return method === "greenhouse" || method === "lever" || method === "company_portal" || method === "manual";
}

export function hasConnectedAccount(rules: AutopilotRules, provider: ConnectedAccountProvider) {
  return rules.connectedAccounts?.[provider]?.status === "connected";
}

function hasEasyApplyAccount(rules: AutopilotRules) {
  return rules.linkedInAccessConfirmed || hasConnectedAccount(rules, "linkedin") || hasConnectedAccount(rules, "indeed");
}

const sensitiveApplicationFields = new Set(["first_name", "last_name", "email", "phone", "work_authorization", "visa_sponsorship"]);

function fallbackAllowed(field: string, rules: AutopilotRules) {
  return rules.useFallbackForNonSensitiveUnknowns && !sensitiveApplicationFields.has(field);
}

function fieldLabel(field: string) {
  return field.replace(/_/g, " ");
}

function bestGuessValue(field: string, profile: Awaited<ReturnType<typeof getProfileBundle>> | null, rules: AutopilotRules) {
  const fallback = rules.nonSensitiveFallbackValue || "Best available answer";
  const userProfile = profile?.profile;
  const firstEducation = profile?.education[0];
  if (field === "location") return userProfile?.location || "Open to the role location or remote work";
  if (field === "current_title") return userProfile?.current_title || userProfile?.desired_title || userProfile?.profession || "Candidate";
  if (field === "total_experience") return userProfile?.years_of_experience !== null && userProfile?.years_of_experience !== undefined ? `${userProfile.years_of_experience} years` : fallback;
  if (field === "expected_salary") return userProfile?.expected_salary || "Negotiable";
  if (field === "notice_period") return userProfile?.notice_period || "Available upon request";
  if (field === "remote_preference") return userProfile?.remote_preference || "Flexible";
  if (field === "willing_to_relocate") return userProfile?.open_to_relocation ? "Yes" : "Open to discussing relocation";
  if (field === "degree") return firstEducation?.degree || "Listed on resume";
  if (field === "school") return firstEducation?.school_name || "Listed on resume";
  if (field === "field_of_study") return firstEducation?.field_of_study || "Listed on resume";
  if (field === "graduation_year") return firstEducation?.end_date || "Listed on resume";
  return fallback;
}

export async function getAutopilotPlan(userId: string) {
  const [profile, jobs] = await Promise.all([
    getProfileBundle(userId),
    prisma.jobListing.findMany({
      where: { user_id: userId, status: { in: ["selected", "resume_generated", "ready_for_review", "draft"] } },
      orderBy: [{ estimated_match_score: "desc" }, { updated_at: "desc" }],
      include: {
        generated_resumes: { orderBy: { created_at: "desc" }, take: 1 },
        applications: { orderBy: { created_at: "desc" }, take: 1 }
      }
    })
  ]);

  const rules = storedRules(profile?.profile?.reusable_answers);
  const items = jobs.map((job) => {
    const method = job.application_method || detectApplicationMethod(job.source, job.job_url);
    const latestResume = job.generated_resumes[0];
    const missingFields = profile ? findMissingApplicationFields(profile, method) : ["profile"];
    const fallbackFields = missingFields.filter((field) => fallbackAllowed(field, rules));
    const blockerFields = missingFields.filter((field) => !fallbackAllowed(field, rules));
    const fallbackAnswers = fallbackFields.map((field) => ({
      field,
      value: bestGuessValue(field, profile, rules)
    }));
    const blockers = [
      ...blockerFields.map((field) => `Missing saved answer: ${fieldLabel(field)}`),
      ...(latestResume ? [] : ["Tailored resume not generated yet"]),
      ...(job.estimated_match_score < rules.minAtsScore ? [`ATS score ${job.estimated_match_score}% is below ${rules.minAtsScore}% minimum`] : []),
      ...(methodAllowed(method, rules) ? [] : [`${method.replace(/_/g, " ")} is not allowed by current autopilot rules`]),
      ...(method === "easy_apply" && !hasEasyApplyAccount(rules) ? ["Connect LinkedIn or Indeed before Easy Apply jobs can run"] : []),
      ...(method === "workday" && !rules.workdayApprovalConfirmed ? ["Enable the Workday browser flow before Workday jobs can run"] : [])
    ];
    const cautions = [
      ...portalCautions(method),
      ...(method === "easy_apply" && hasEasyApplyAccount(rules) ? ["Will use the connected job-board account for this application."] : []),
      ...(needsPerJobPortalPermission(method) && rules.requirePerJobPermissionForOtherPortals ? ["Extra checkpoint enabled for this external portal before final submit."] : []),
      ...(fallbackAnswers.length ? [`Will fill best-guess non-sensitive fields and email the user what was used: ${fallbackAnswers.map((answer) => fieldLabel(answer.field)).join(", ")}.`] : [])
    ];
    const status = blockers.length ? "needs_setup" : cautions.length ? "attempt_with_pause_rules" : "ready_for_overnight";

    return {
      id: job.id,
      title: job.job_title,
      company: job.company_name,
      location: job.location,
      method,
      score: job.estimated_match_score,
      resumeId: latestResume?.id ?? null,
      applicationId: job.applications[0]?.id ?? null,
      status,
      blockers,
      cautions,
      fallbackAnswers,
      supportMessage: applicationSupportMessage(method),
      url: job.job_url
    };
  });

  const cappedItems = items.slice(0, rules.maxJobsPerRun);
  return {
    rules,
    runner: {
      mode: Object.values(rules.connectedAccounts ?? {}).some((account) => account?.status === "connected") || rules.linkedInAccessConfirmed ? "connected_accounts" : "not_connected",
      localBrowserPort: rules.localBrowserPort,
      requiresLocalRunner: true,
      connectedWorkflows: {
        easyApply: hasEasyApplyAccount(rules),
        google: hasConnectedAccount(rules, "google"),
        workday: rules.workdayApprovalConfirmed
      },
      otherPortalPolicy: rules.requirePerJobPermissionForOtherPortals ? "ask_user_before_final_submit" : "batch_authorization_only"
    },
    totals: {
      selected: jobs.length,
      inRunLimit: cappedItems.length,
      ready: cappedItems.filter((item) => item.status === "ready_for_overnight").length,
      attemptable: cappedItems.filter((item) => item.status === "attempt_with_pause_rules").length,
      needsSetup: cappedItems.filter((item) => item.status === "needs_setup").length
    },
    items: cappedItems
  };
}

export function mergeAutopilotRules(existing: unknown, updates: Partial<AutopilotRules>) {
  const reusable = typeof existing === "object" && existing ? { ...(existing as Record<string, unknown>) } : {};
  reusable.autopilot = { ...storedRules(existing), ...updates };
  return reusable;
}
