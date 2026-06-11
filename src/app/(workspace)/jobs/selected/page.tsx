import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { SelectedJobsWorkspace } from "@/components/selected-jobs-workspace";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function SelectedJobsPage() {
  const user = await requirePageUser();
  const jobs = await prisma.jobListing.findMany({
    where: { user_id: user.id, status: { in: ["selected", "resume_generated", "ready_for_review", "draft", "failed"] } },
    orderBy: { updated_at: "desc" },
    include: { generated_resumes: { orderBy: { created_at: "desc" }, take: 1 }, applications: { orderBy: { created_at: "desc" }, take: 1 } }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Selected Jobs</h1>
        <p className="mt-1 text-sm text-slate-600">These are the jobs CareerPilot will work on after resumes are ready and you approve the batch.</p>
      </div>
      {jobs.length ? (
        <SelectedJobsWorkspace
          jobs={jobs.map((job) => ({
            id: job.id,
            title: job.job_title,
            company: job.company_name,
            location: job.location,
            source: job.source,
            jobUrl: job.job_url,
            description: job.description,
            status: job.status,
            applicationMethod: job.application_method,
            score: job.estimated_match_score,
            resumeId: job.generated_resumes[0]?.id ?? null,
            applicationStatus: job.applications[0]?.application_status ?? null
          }))}
        />
      ) : (
        <EmptyState title="No selected jobs">
          <Link href="/jobs/search" className="font-semibold text-brand">
            Search jobs
          </Link>
        </EmptyState>
      )}
    </div>
  );
}
