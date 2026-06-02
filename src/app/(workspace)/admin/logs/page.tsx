import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";

export default async function AdminLogsPage() {
  await requirePageAdmin();
  const logs = await prisma.auditLog.findMany({
    orderBy: { created_at: "desc" },
    include: { user: { select: { email: true, full_name: true } } },
    take: 250
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">System Logs</h1>
        <p className="mt-1 text-sm text-slate-600">Audit trail for signups, profile updates, searches, selections, resumes, drafts, submissions, admin views, and errors.</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-sm">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-field text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-3">{log.created_at.toLocaleString()}</td>
                <td className="px-4 py-3">{log.user?.email ?? "System"}</td>
                <td className="px-4 py-3 font-semibold text-ink">{log.action}</td>
                <td className="px-4 py-3">{log.entity_type} {log.entity_id ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
