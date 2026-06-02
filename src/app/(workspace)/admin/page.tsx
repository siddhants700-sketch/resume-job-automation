import Link from "next/link";
import { Briefcase, ClipboardList, FileText, Users } from "lucide-react";
import { MetricCard } from "@/components/metric-card";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";

export default async function AdminDashboardPage() {
  await requirePageAdmin();
  const [users, applications, resumes, drafts, latestApplications] = await Promise.all([
    prisma.user.count(),
    prisma.application.count(),
    prisma.generatedResume.count(),
    prisma.applicationDraft.count({ where: { status: "pending_user_input" } }),
    prisma.application.findMany({
      orderBy: { updated_at: "desc" },
      take: 6,
      include: { user: true, job_listing: true }
    })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Master view across users, searches, resumes, drafts, applications, and audit logs.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <MetricCard label="Users" value={users} icon={<Users className="h-5 w-5" />} />
        <MetricCard label="Applications" value={applications} icon={<Briefcase className="h-5 w-5" />} />
        <MetricCard label="Resumes" value={resumes} icon={<FileText className="h-5 w-5" />} />
        <MetricCard label="Drafts pending" value={drafts} icon={<ClipboardList className="h-5 w-5" />} />
      </div>
      <section className="rounded-lg border border-line bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-semibold text-ink">Latest Applications</h2>
          <Link href="/admin/applications" className="text-sm font-semibold text-brand">View all</Link>
        </div>
        <div className="divide-y divide-line">
          {latestApplications.map((application) => (
            <div key={application.id} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="font-semibold text-ink">{application.job_listing.job_title}</p>
                <p className="text-sm text-slate-600">{application.user.full_name} - {application.job_listing.company_name}</p>
              </div>
              <StatusBadge value={application.application_status} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
