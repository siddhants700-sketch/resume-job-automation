import { ApplicationDashboardCharts } from "@/components/application-dashboard-charts";
import { applicationIssueReason, friendlyStatusLabel, JOB_REQUISITION_CLOSED_TEXT } from "@/lib/application-status";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shortDay(date: Date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);
}

function methodLabel(value: string) {
  return value.replace(/_/g, " ");
}

export default async function DashboardPage() {
  const user = await requirePageUser();
  const [applications, pendingDrafts] = await Promise.all([
    prisma.application.findMany({
      where: { user_id: user.id, application_status: { in: ["submitted", "failed", "needs_user_info"] } },
      orderBy: { updated_at: "desc" },
      take: 250,
      include: { job_listing: true, generated_resume: true }
    }),
    prisma.applicationDraft.findMany({
      where: { user_id: user.id, status: "pending_user_input" },
      orderBy: { updated_at: "desc" },
      include: { job_listing: { select: { id: true } } }
    })
  ]);

  const submitted = applications.filter((application) => application.application_status === "submitted").length;
  const failed = applications.filter((application) => application.application_status === "failed").length;
  const needsInput = applications.filter((application) => application.application_status === "needs_user_info").length;
  const needsInputTotal = Math.max(needsInput, pendingDrafts.length);
  const draftByJobId = new Map(pendingDrafts.map((draft) => [draft.job_listing.id, draft.id]));

  const methodTotals = new Map<string, number>();
  applications.forEach((application) => {
    methodTotals.set(application.application_method, (methodTotals.get(application.application_method) ?? 0) + 1);
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return date;
  });
  const trend = days.map((date) => {
    const key = dayKey(date);
    const dayApplications = applications.filter((application) => dayKey(application.updated_at) === key);
    return {
      label: shortDay(date),
      applied: dayApplications.filter((application) => application.application_status === "submitted").length,
      needsInput: dayApplications.filter((application) => application.application_status === "needs_user_info").length,
      unable: dayApplications.filter((application) => application.application_status === "failed").length
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Job Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">One place to see what applied, what needs input, and what could not be completed.</p>
      </div>
      <ApplicationDashboardCharts
        outcomes={[
          { key: "all", label: "Attempted", value: applications.length, href: "/applications/applied", tone: "neutral" },
          { key: "submitted", label: "Applied", value: submitted, href: "/applications/applied?status=submitted", tone: "good" },
          { key: "needs_user_info", label: "Needs input", value: needsInputTotal, href: "/drafts", tone: "warn" },
          { key: "failed", label: "Unable to apply", value: failed, href: "/applications/applied?status=failed", tone: "bad" }
        ]}
        methods={Array.from(methodTotals.entries())
          .map(([key, value]) => ({ key, label: methodLabel(key), value }))
          .sort((left, right) => right.value - left.value)}
        trend={trend}
        rows={applications.slice(0, 30).map((application) => ({
          id: application.id,
          jobId: application.job_listing_id,
          title: application.job_listing.job_title,
          company: application.job_listing.company_name,
          location: application.job_listing.location ?? "Location not listed",
          availability: application.job_listing.status === "unavailable" ? "unavailable" : "available",
          status: application.application_status as "submitted" | "needs_user_info" | "failed",
          statusLabel: friendlyStatusLabel(application.application_status),
          method: application.application_method,
          reason:
            application.job_listing.status === "unavailable"
              ? JOB_REQUISITION_CLOSED_TEXT
              : application.application_status === "submitted"
              ? "CareerPilot recorded a successful submitted application."
              : applicationIssueReason({ notes: application.notes, snapshot: application.confirmation_snapshot }),
          jobHref: `/jobs/${application.job_listing_id}`,
          inputHref: application.application_status === "needs_user_info" ? `/drafts${draftByJobId.get(application.job_listing_id) ? `#draft-${draftByJobId.get(application.job_listing_id)}` : ""}` : undefined,
          resumeHref: application.generated_resume ? `/resumes/${application.generated_resume.id}` : undefined,
          siteUrl: application.job_listing.external_apply_url || application.job_listing.job_url
        }))}
      />
    </div>
  );
}
