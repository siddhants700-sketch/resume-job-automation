import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";

export default async function AdminApplicationsPage() {
  await requirePageAdmin();
  const applications = await prisma.application.findMany({
    orderBy: { updated_at: "desc" },
    include: { user: true, job_listing: true, generated_resume: true },
    take: 250
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Applications</h1>
        <p className="mt-1 text-sm text-slate-600">All application records across users.</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-sm">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-field text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Job</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">ATS</th>
              <th className="px-4 py-3">Submitted</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {applications.map((application) => (
              <tr key={application.id}>
                <td className="px-4 py-3">{application.user.full_name}<p className="text-slate-600">{application.user.email}</p></td>
                <td className="px-4 py-3">{application.job_listing.job_title}<p className="text-slate-600">{application.job_listing.company_name}</p></td>
                <td className="px-4 py-3"><StatusBadge value={application.application_method} /></td>
                <td className="px-4 py-3"><StatusBadge value={application.application_status} /></td>
                <td className="px-4 py-3">{application.generated_resume?.ats_score ?? "None"}</td>
                <td className="px-4 py-3">{application.submitted_at?.toLocaleDateString() ?? "Not submitted"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
