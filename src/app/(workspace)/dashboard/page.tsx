import Link from "next/link";
import { Briefcase, ClipboardList, FileText, Gauge } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { EmptyState } from "@/components/empty-state";
import { MetricCard } from "@/components/metric-card";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const [jobs, resumes, drafts, applications, recentJobs] = await Promise.all([
    prisma.jobListing.count({ where: { user_id: user.id } }),
    prisma.generatedResume.count({ where: { user_id: user.id } }),
    prisma.applicationDraft.count({ where: { user_id: user.id, status: "pending_user_input" } }),
    prisma.application.count({ where: { user_id: user.id, application_status: "submitted" } }),
    prisma.jobListing.findMany({ where: { user_id: user.id }, orderBy: { updated_at: "desc" }, take: 5 })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Private career workspace for profile, resume, job, draft, and application records.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <MetricCard label="Jobs tracked" value={jobs} icon={<Briefcase className="h-5 w-5" />} />
        <MetricCard label="Resumes generated" value={resumes} icon={<FileText className="h-5 w-5" />} />
        <MetricCard label="Drafts pending" value={drafts} icon={<ClipboardList className="h-5 w-5" />} />
        <MetricCard label="Submitted" value={applications} icon={<Gauge className="h-5 w-5" />} />
      </div>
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
                <div>
                  <p className="font-semibold text-ink">{job.job_title}</p>
                  <p className="text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex gap-2">
                    <StatusBadge value={job.status} />
                    <StatusBadge value={job.application_method} />
                  </div>
                </div>
                <AtsMeter score={job.estimated_match_score} />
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
