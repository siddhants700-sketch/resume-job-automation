import Link from "next/link";
import { AdminUserActions } from "@/components/admin-user-actions";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";

export default async function AdminUsersPage() {
  await requirePageAdmin();
  const users = await prisma.user.findMany({
    orderBy: { created_at: "desc" },
    include: {
      _count: { select: { job_listings: true, generated_resumes: true, applications: true, drafts: true } }
    }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Users</h1>
        <p className="mt-1 text-sm text-slate-600">Master admin can view profiles, deactivate users, and reset access.</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-white shadow-sm">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-field text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Records</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${user.id}`} className="font-semibold text-ink hover:text-brand">{user.full_name}</Link>
                  <p className="text-slate-600">{user.email}</p>
                </td>
                <td className="px-4 py-3 capitalize">{user.role.replace(/_/g, " ")}</td>
                <td className="px-4 py-3"><StatusBadge value={user.is_active ? "active" : "inactive"} /></td>
                <td className="px-4 py-3">
                  Jobs {user._count.job_listings}, Resumes {user._count.generated_resumes}, Applications {user._count.applications}, Drafts {user._count.drafts}
                </td>
                <td className="px-4 py-3"><AdminUserActions userId={user.id} isActive={user.is_active} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
