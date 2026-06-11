import Link from "next/link";
import { type ApplicationStatus } from "@prisma/client";
import { AtsMeter } from "@/components/ats-meter";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { friendlySourceLabel } from "@/lib/job-source.mjs";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

const allowedStatuses = new Set(["submitted", "failed", "needs_user_info", "ready_for_review", "draft"]);

export default async function AppliedJobsPage({ searchParams }: { searchParams?: Promise<{ status?: string }> }) {
  const user = await requirePageUser();
  const query = await searchParams;
  const status = query?.status && allowedStatuses.has(query.status) ? (query.status as ApplicationStatus) : null;
  const applications = await prisma.application.findMany({
    where: { user_id: user.id, ...(status ? { application_status: status } : {}) },
    orderBy: { updated_at: "desc" },
    include: { job_listing: true, generated_resume: true }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Applied Jobs</h1>
        <p className="mt-1 text-sm text-slate-600">
          {status ? `Showing ${status.replace(/_/g, " ")} records.` : "Track application records, receipt numbers, and the resume used for each submission."}
        </p>
        {status ? (
          <Link href="/applications/applied" className="mt-2 inline-flex text-sm font-semibold text-brand">
            Clear filter
          </Link>
        ) : null}
      </div>
      {applications.length ? (
        <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-sm">
          <table className="min-w-full divide-y divide-line text-sm">
            <thead className="bg-field text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Application</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">ATS</th>
                <th className="px-4 py-3">Confirmation</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {applications.map((application) => (
                <tr key={application.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{application.job_listing.job_title}</p>
                    <p className="text-slate-600">{application.job_listing.company_name} - {application.job_listing.location ?? "Location not listed"}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={application.application_method} />
                      <a href={application.job_listing.job_url} target="_blank" rel="noreferrer" className="font-semibold text-brand">
                        View on {friendlySourceLabel(application.job_listing.source)}
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge value={application.application_status} /></td>
                  <td className="px-4 py-3">{application.generated_resume ? <AtsMeter score={application.generated_resume.ats_score} /> : "No resume"}</td>
                  <td className="px-4 py-3">
                    {application.confirmation_number ? (
                      <div>
                        <p className="font-semibold text-ink">{application.confirmation_number}</p>
                        <p className="text-xs text-slate-500">CareerPilot receipt</p>
                      </div>
                    ) : (
                      "None"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/jobs/${application.job_listing_id}`} className="font-semibold text-brand">Job</Link>
                      {application.generated_resume ? <Link href={`/resumes/${application.generated_resume.id}`} className="font-semibold text-brand">Resume</Link> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No application records" />
      )}
    </div>
  );
}
