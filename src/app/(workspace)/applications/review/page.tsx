import Link from "next/link";
import { ApplicationSubmitPanel } from "@/components/application-submit-panel";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function ApplicationReviewPage() {
  const user = await requirePageUser();
  const applications = await prisma.application.findMany({
    where: { user_id: user.id, application_status: { in: ["ready_for_review", "needs_user_info", "draft"] } },
    orderBy: { updated_at: "desc" },
    include: { job_listing: true, generated_resume: true }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Application Review</h1>
        <p className="mt-1 text-sm text-slate-600">Review assisted applications, give per-job permission where required, then record external confirmation evidence in CareerPilot.</p>
      </div>
      {applications.length ? (
        <div className="space-y-4">
          {applications.map((application) => (
            <article key={application.id} className="rounded-lg border border-line bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:justify-between">
                <div>
                  <p className="font-semibold text-ink">{application.job_listing.job_title}</p>
                  <p className="text-sm text-slate-600">{application.job_listing.company_name} - {application.job_listing.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <StatusBadge value={application.application_status} />
                    <span className="text-xs font-semibold capitalize text-slate-500">{application.application_method.replace(/_/g, " ")}</span>
                    {application.generated_resume ? (
                      <Link href={`/resumes/${application.generated_resume.id}`} className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                        Resume {application.generated_resume.ats_score}%
                      </Link>
                    ) : null}
                  </div>
                  {application.notes ? <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{application.notes}</p> : null}
                </div>
                {application.application_status === "ready_for_review" ? <div className="w-full max-w-md"><ApplicationSubmitPanel applicationId={application.id} jobUrl={application.job_listing.job_url} /></div> : null}
                {application.application_status !== "ready_for_review" ? (
                  <Link href="/drafts" className="focus-ring h-fit rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
                    Complete Draft
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No applications ready for review" />
      )}
    </div>
  );
}
