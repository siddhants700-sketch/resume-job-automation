import Link from "next/link";
import { AtsMeter } from "@/components/ats-meter";
import { ClientActionButton } from "@/components/client-action-button";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function SelectedJobsPage() {
  const user = await requirePageUser();
  const jobs = await prisma.jobListing.findMany({
    where: { user_id: user.id, status: { in: ["selected", "resume_generated", "ready_for_review", "draft"] } },
    orderBy: { updated_at: "desc" },
    include: { generated_resumes: { orderBy: { created_at: "desc" }, take: 1 }, applications: { orderBy: { created_at: "desc" }, take: 1 } }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Selected Jobs</h1>
        <p className="mt-1 text-sm text-slate-600">Generate the resume, then open application review. CareerPilot records a submission only after permission and portal confirmation evidence.</p>
      </div>
      {jobs.length ? (
        <div className="space-y-3">
          {jobs.map((job) => {
            const latestApplication = job.applications[0];
            const hasReview = latestApplication?.application_status === "ready_for_review";

            return (
            <article key={job.id} className="rounded-lg border border-line bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <Link href={`/jobs/${job.id}`} className="font-semibold text-ink hover:text-brand">
                    {job.job_title}
                  </Link>
                  <p className="text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <StatusBadge value={job.status} />
                    <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                      Resume {job.generated_resumes.length ? "ready" : "needed"}
                    </span>
                  </div>
                </div>
                <AtsMeter score={job.estimated_match_score} />
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <ClientActionButton endpoint={`/api/resume/generate/${job.id}`} label={job.generated_resumes.length ? "Regenerate Resume" : "Generate Resume"} successMessage="Resume ready" />
                {hasReview ? (
                  <Link href="/applications/review" className="focus-ring rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-black">
                    Open Final Review
                  </Link>
                ) : (
                  <ClientActionButton endpoint={`/api/applications/prepare/${job.id}`} label="Prepare Final Review" successMessage="Review step ready" className="rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field" />
                )}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Prepare Final Review checks for missing fields and sends you to Drafts or Application Review. It does not mark the job applied without confirmation evidence.
              </p>
            </article>
          );
          })}
        </div>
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
