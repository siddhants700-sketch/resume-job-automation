import { ResumeViewSwitcher } from "@/components/resume-view-switcher";
import { canonicalResumeContent } from "@/lib/resume";
import Link from "next/link";
import { ClientActionButton } from "@/components/client-action-button";
import { CoverLetterPreview } from "@/components/cover-letter-preview";
import { ResumePreview, type ResumePreviewContent } from "@/components/resume-preview";
import { canReadUserResource } from "@/lib/access-control";
import type { CoverLetterContent } from "@/lib/cover-letter";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";
import { notFound, redirect } from "next/navigation";

export default async function ResumeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const resume = await prisma.generatedResume.findUnique({ where: { id }, include: { job_listing: true } });
  if (!resume) notFound();
  if (!canReadUserResource(user, resume.user_id)) redirect("/dashboard");
  const latestApplication = await prisma.application.findFirst({
    where: { user_id: user.id, generated_resume_id: resume.id },
    orderBy: { created_at: "desc" }
  });
  const hasReview = latestApplication?.application_status === "ready_for_review";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Resume Preview</h1>
          <p className="mt-1 text-sm text-slate-600">{resume.job_listing.company_name} - {resume.job_listing.job_title}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/api/resume/${resume.id}/download`} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
            Download PDF
          </Link>
          <Link href={`/api/resume/${resume.id}/download?format=word`} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
            Download Word
          </Link>
          {resume.cover_letter_json ? (
            <>
              <Link href={`/api/resume/${resume.id}/cover-letter/download`} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
                Cover Letter PDF
              </Link>
              <Link href={`/api/resume/${resume.id}/cover-letter/download?format=word`} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
                Cover Letter Word
              </Link>
            </>
          ) : null}
          <ClientActionButton endpoint={`/api/resume/${resume.id}/cover-letter/generate`} label={resume.cover_letter_json ? "Regenerate Cover Letter" : "Generate Cover Letter"} successMessage="Cover letter ready" className="rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field" />
          <ClientActionButton endpoint={`/api/resume/${resume.id}/regenerate`} label="Regenerate" successMessage="Resume updated" inferSuccessHref={false} />
          {hasReview ? (
            <Link href="/applications/review" className="focus-ring rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-black">
              Open Final Review
            </Link>
          ) : (
            <ClientActionButton endpoint={`/api/applications/prepare/${resume.job_listing.id}`} label="Prepare Final Review" successMessage="Review step ready" className="rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-black" />
          )}
        </div>
      </div>
      <section className="rounded-lg border border-line bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-ink">What happens next</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Prepare Final Review checks required fields and moves you to the final confirmation screen. The job is not recorded as applied until you confirm submission there.
        </p>
      </section>
      {resume.cover_letter_json ? (
        <section className="space-y-4">
          <div className="rounded-lg border border-line bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-ink">Cover Letter Preview</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Optional cover letter generated from this job description and the tailored resume.</p>
          </div>
          <CoverLetterPreview content={resume.cover_letter_json as unknown as CoverLetterContent} />
        </section>
      ) : null}
      <ResumeViewSwitcher pdfUrl={`/api/resume/${resume.id}/download?preview=1`}>
      <ResumePreview content={canonicalResumeContent(resume.resume_content_json) as ResumePreviewContent} score={resume.ats_score} />
      </ResumeViewSwitcher>
    </div>
  );
}
