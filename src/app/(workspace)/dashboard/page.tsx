import Link from "next/link";
import { AlertTriangle, Briefcase, CheckCircle2, ClipboardList, FileText, Gauge, Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { MetricCard } from "@/components/metric-card";
import { StatusBadge } from "@/components/status-badge";
import { applicationIssueReason } from "@/lib/application-status";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const [jobs, resumes, drafts, submittedApplications, unableApplications, needsInputApplications, recentJobs, recentApplications] = await Promise.all([
    prisma.jobListing.count({ where: { user_id: user.id } }),
    prisma.generatedResume.count({ where: { user_id: user.id } }),
    prisma.applicationDraft.count({ where: { user_id: user.id, status: "pending_user_input" } }),
    prisma.application.count({ where: { user_id: user.id, application_status: "submitted" } }),
    prisma.application.count({ where: { user_id: user.id, application_status: "failed" } }),
    prisma.application.count({ where: { user_id: user.id, application_status: "needs_user_info" } }),
    prisma.jobListing.findMany({ where: { user_id: user.id }, orderBy: { updated_at: "desc" }, take: 5 }),
    prisma.application.findMany({
      where: { user_id: user.id, application_status: { in: ["submitted", "failed", "needs_user_info"] } },
      orderBy: { updated_at: "desc" },
      take: 8,
      include: { job_listing: true, generated_resume: true }
    })
  ]);
  const totalAttempted = submittedApplications + unableApplications + needsInputApplications;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Application command center: what was found, what got applied, and what needs attention.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <MetricCard label="Jobs tracked" value={jobs} icon={<Briefcase className="h-5 w-5" />} />
        <MetricCard label="Resumes generated" value={resumes} icon={<FileText className="h-5 w-5" />} />
        <MetricCard label="Needs action" value={drafts + needsInputApplications} icon={<ClipboardList className="h-5 w-5" />} />
        <MetricCard label="Applied" value={submittedApplications} icon={<Gauge className="h-5 w-5" />} />
      </div>
      <section className="glass-panel p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Batch health</p>
            <h2 className="mt-2 text-xl font-semibold text-ink">Application outcomes</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Every attempt lands in one of these buckets so users know what happened.</p>
          </div>
          <Link href="/applications/applied" className="focus-ring glass-secondary inline-flex w-fit items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-white">
            View all records
          </Link>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-white/65 bg-white/62 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-600">Attempted</p>
              <Search aria-hidden="true" className="h-5 w-5 text-[#2f7669]" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-ink">{totalAttempted}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-emerald-800">Applied</p>
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-emerald-700" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-emerald-950">{submittedApplications}</p>
          </div>
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-amber-800">Needs input</p>
              <ClipboardList aria-hidden="true" className="h-5 w-5 text-amber-700" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-amber-950">{needsInputApplications}</p>
          </div>
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/80 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-rose-800">Unable to apply</p>
              <AlertTriangle aria-hidden="true" className="h-5 w-5 text-rose-700" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-rose-950">{unableApplications}</p>
          </div>
        </div>
        {recentApplications.length ? (
          <div className="mt-5 space-y-3">
            {recentApplications.map((application) => (
              <article key={application.id} className="rounded-2xl border border-white/65 bg-white/64 p-4 shadow-sm backdrop-blur-xl">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{application.job_listing.job_title}</p>
                      <StatusBadge value={application.application_status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{application.job_listing.company_name} - {application.job_listing.location ?? "Location not listed"}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {application.application_status === "submitted"
                        ? "CareerPilot recorded a submitted application."
                        : applicationIssueReason({ notes: application.notes, snapshot: application.confirmation_snapshot })}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/jobs/${application.job_listing_id}`} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                      Job
                    </Link>
                    {application.generated_resume ? (
                      <Link href={`/resumes/${application.generated_resume.id}`} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                        Resume
                      </Link>
                    ) : null}
                    <a href={application.job_listing.job_url} target="_blank" rel="noreferrer" className="focus-ring glass-primary px-3 py-2 text-xs font-semibold hover:brightness-105">
                      Job site
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-line bg-white/50 p-6 text-sm text-slate-600">No application attempts yet.</div>
        )}
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">Recent Jobs</h2>
          <Link href="/jobs/search" className="text-sm font-semibold text-brand">
            Search jobs
          </Link>
        </div>
        {recentJobs.length ? (
          <div className="space-y-3">
            {recentJobs.map((job) => (
              <Link key={job.id} href={`/jobs/${job.id}`} className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4 shadow-sm hover:border-brand/40 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{job.job_title}</p>
                  <p className="text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex gap-2">
                    <StatusBadge value={job.status} />
                    <StatusBadge value={job.application_method} />
                  </div>
                </div>
                <span className="text-sm font-semibold text-brand">Open job</span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title="No jobs yet">
            <Link href="/jobs/search" className="font-semibold text-brand">
              Start a search
            </Link>
          </EmptyState>
        )}
      </section>
    </div>
  );
}
