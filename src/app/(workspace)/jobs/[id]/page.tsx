import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ClientActionButton } from "@/components/client-action-button";
import { StatusBadge } from "@/components/status-badge";
import { canReadUserResource } from "@/lib/access-control";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";
import { notFound, redirect } from "next/navigation";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const job = await prisma.jobListing.findUnique({
    where: { id },
    include: { generated_resumes: { orderBy: { created_at: "desc" } }, applications: { orderBy: { created_at: "desc" } }, drafts: true }
  });
  if (!job) notFound();
  if (!canReadUserResource(user, job.user_id)) redirect("/dashboard");
  const latestApplication = job.applications[0];
  const hasReview = latestApplication?.application_status === "ready_for_review";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">{job.job_title}</h1>
        <p className="mt-1 text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <StatusBadge value={job.status} />
          <a href={job.job_url} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-brand hover:bg-field">
            Open original source
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <article className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Job Description</h2>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{job.description}</p>
          <h3 className="mt-5 text-sm font-semibold uppercase text-slate-500">Requirements</h3>
          <p className="mt-2 text-sm text-slate-700">{job.requirements.join(", ")}</p>
          <h3 className="mt-5 text-sm font-semibold uppercase text-slate-500">Preferred Qualifications</h3>
          <p className="mt-2 text-sm text-slate-700">{job.preferred_qualifications.join(", ") || "None listed"}</p>
        </article>
        <aside className="space-y-3">
          <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-ink">Workflow</h2>
            <div className="mt-4 space-y-3">
              <ClientActionButton endpoint={`/api/resume/generate/${job.id}`} label={job.generated_resumes.length ? "Regenerate Resume" : "Generate Resume"} successMessage="Resume ready" />
              {hasReview ? (
                <Link href="/applications/review" className="focus-ring inline-flex rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-black">
                  Open Final Review
                </Link>
              ) : (
                <ClientActionButton endpoint={`/api/applications/prepare/${job.id}`} label="Prepare Final Review" successMessage="Review step ready" className="rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field" />
              )}
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Final submission is a separate confirmation step. CareerPilot will email a receipt after you confirm.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-ink">Records</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              {job.generated_resumes.map((resume) => (
                <Link key={resume.id} href={`/resumes/${resume.id}`} className="block font-semibold text-brand">
                  Resume score {resume.ats_score}%
                </Link>
              ))}
              {job.applications.map((application) => (
                <Link key={application.id} href="/applications/review" className="block font-semibold text-brand">
                  Application {application.application_status.replace(/_/g, " ")}
                </Link>
              ))}
              {job.drafts.map((draft) => (
                <Link key={draft.id} href="/drafts" className="block font-semibold text-brand">
                  Draft {draft.status.replace(/_/g, " ")}
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
