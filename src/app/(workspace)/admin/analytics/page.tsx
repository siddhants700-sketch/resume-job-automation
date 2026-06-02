import { MetricCard } from "@/components/metric-card";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";

export default async function AdminAnalyticsPage() {
  await requirePageAdmin();
  const [users, activeUsers, jobs, resumes, draftsPending, submittedApplications, applicationsByStatus, jobsByStatus] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { is_active: true } }),
    prisma.jobListing.count(),
    prisma.generatedResume.count(),
    prisma.applicationDraft.count({ where: { status: "pending_user_input" } }),
    prisma.application.count({ where: { application_status: "submitted" } }),
    prisma.application.groupBy({ by: ["application_status"], _count: true }),
    prisma.jobListing.groupBy({ by: ["status"], _count: true })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Analytics</h1>
        <p className="mt-1 text-sm text-slate-600">System-wide activity by users, applications, resumes, drafts, and statuses.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Users" value={users} />
        <MetricCard label="Active" value={activeUsers} />
        <MetricCard label="Jobs" value={jobs} />
        <MetricCard label="Resumes" value={resumes} />
        <MetricCard label="Drafts" value={draftsPending} />
        <MetricCard label="Submitted" value={submittedApplications} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Applications By Status</h2>
          <div className="mt-4 space-y-3">
            {applicationsByStatus.map((item) => (
              <div key={item.application_status} className="flex items-center justify-between">
                <StatusBadge value={item.application_status} />
                <span className="font-semibold">{item._count}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Jobs By Status</h2>
          <div className="mt-4 space-y-3">
            {jobsByStatus.map((item) => (
              <div key={item.status} className="flex items-center justify-between">
                <StatusBadge value={item.status} />
                <span className="font-semibold">{item._count}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
