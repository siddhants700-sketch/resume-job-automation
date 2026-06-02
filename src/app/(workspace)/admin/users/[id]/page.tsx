import Link from "next/link";
import { AdminUserActions } from "@/components/admin-user-actions";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageAdmin } from "@/lib/page-auth";
import { notFound } from "next/navigation";

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageAdmin();
  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      profile: true,
      skills: true,
      work_experience: true,
      education: true,
      applications: { orderBy: { updated_at: "desc" }, include: { job_listing: true }, take: 20 },
      generated_resumes: { orderBy: { created_at: "desc" }, include: { job_listing: true }, take: 20 },
      drafts: { orderBy: { updated_at: "desc" }, include: { job_listing: true }, take: 20 }
    }
  });
  if (!user) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">{user.full_name}</h1>
          <p className="mt-1 text-sm text-slate-600">{user.email} - {user.role.replace(/_/g, " ")}</p>
        </div>
        <AdminUserActions userId={user.id} isActive={user.is_active} />
      </div>
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Profile</h2>
          <dl className="mt-3 space-y-2 text-sm text-slate-700">
            <div><dt className="font-semibold">Title</dt><dd>{user.profile?.current_title ?? "None"}</dd></div>
            <div><dt className="font-semibold">Location</dt><dd>{user.profile?.location ?? "None"}</dd></div>
            <div><dt className="font-semibold">Experience</dt><dd>{user.profile?.years_of_experience ?? 0} years</dd></div>
          </dl>
        </div>
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Skills</h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">{user.skills.map((skill) => skill.name).join(", ") || "None"}</p>
        </div>
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Education</h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">{user.education.map((item) => `${item.degree}, ${item.school_name}`).join("; ") || "None"}</p>
        </div>
      </section>
      <section className="grid gap-4 xl:grid-cols-3">
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Applications</h2>
          <div className="mt-3 space-y-3">
            {user.applications.map((application) => (
              <div key={application.id}>
                <p className="text-sm font-semibold">{application.job_listing.job_title}</p>
                <StatusBadge value={application.application_status} />
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Resumes</h2>
          <div className="mt-3 space-y-3">
            {user.generated_resumes.map((resume) => (
              <Link key={resume.id} href={`/resumes/${resume.id}`} className="block text-sm font-semibold text-brand">
                {resume.job_listing.job_title} - {resume.ats_score}%
              </Link>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Drafts</h2>
          <div className="mt-3 space-y-3">
            {user.drafts.map((draft) => (
              <div key={draft.id}>
                <p className="text-sm font-semibold">{draft.job_listing.job_title}</p>
                <StatusBadge value={draft.status} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
