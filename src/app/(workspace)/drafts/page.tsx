import Link from "next/link";
import { DraftAnswerForm } from "@/components/draft-answer-form";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function DraftsPage() {
  const user = await requirePageUser();
  const drafts = await prisma.applicationDraft.findMany({
    where: { user_id: user.id },
    orderBy: { updated_at: "desc" },
    include: { job_listing: true }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Draft Applications</h1>
        <p className="mt-1 text-sm text-slate-600">Incomplete applications remain here until missing fields are completed.</p>
      </div>
      {drafts.length ? (
        <div className="space-y-4">
          {drafts.map((draft) => (
            <article key={draft.id} className="rounded-lg border border-line bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="font-semibold text-ink">{draft.job_listing.job_title}</p>
                  <p className="text-sm text-slate-600">{draft.job_listing.company_name} - {draft.job_listing.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge value={draft.status} />
                    <StatusBadge value={draft.job_listing.application_method} />
                  </div>
                  <p className="mt-3 text-sm text-slate-600">Missing: {draft.missing_fields.join(", ") || "None"}</p>
                </div>
                <Link href={`/jobs/${draft.job_listing_id}`} className="text-sm font-semibold text-brand">
                  View job
                </Link>
              </div>
              {draft.status === "pending_user_input" && draft.missing_fields.length ? <DraftAnswerForm draftId={draft.id} missingFields={draft.missing_fields} /> : null}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No drafts" />
      )}
    </div>
  );
}
