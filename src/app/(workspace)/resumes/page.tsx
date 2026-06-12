import Link from "next/link";
import { AtsMeter } from "@/components/ats-meter";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function ResumesPage() {
  const user = await requirePageUser();
  const resumes = await prisma.generatedResume.findMany({
    where: { user_id: user.id },
    orderBy: { created_at: "desc" },
    include: { job_listing: true }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Resumes</h1>
        <p className="mt-1 text-sm text-slate-600">ATS-friendly resumes generated from truthful profile data and selected job descriptions.</p>
        <Link href="/resume-lab" className="focus-ring mt-3 inline-flex rounded-md bg-[#1d1d1f] px-3 py-2 text-sm font-semibold text-white hover:bg-black">
          Create resume from JD
        </Link>
      </div>
      {resumes.length ? (
        <div className="space-y-3">
          {resumes.map((resume) => (
            <article key={resume.id} className="rounded-lg border border-line bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <Link href={`/resumes/${resume.id}`} className="font-semibold text-ink hover:text-brand">
                    {resume.resume_title}
                  </Link>
                  <p className="text-sm text-slate-600">{resume.job_listing.company_name} - {resume.job_listing.job_title}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge value={resume.job_listing.status} />
                    <Link href={`/api/resume/${resume.id}/download`} className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                      Download PDF
                    </Link>
                    <Link href={`/api/resume/${resume.id}/download?format=word`} className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                      Download Word
                    </Link>
                    <Link href={`/resumes/${resume.id}/ats`} className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                      ATS Report
                    </Link>
                  </div>
                </div>
                <AtsMeter score={resume.ats_score} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No resumes generated" />
      )}
    </div>
  );
}
