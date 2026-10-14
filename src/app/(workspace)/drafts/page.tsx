import Link from "next/link";
import { DraftAnswerForm } from "@/components/draft-answer-form";
import { DraftRemoveButton } from "@/components/draft-remove-button";
import { EmptyState } from "@/components/empty-state";
import { PortalLoginHandoff } from "@/components/portal-login-handoff";
import { StatusBadge } from "@/components/status-badge";
import { friendlyFieldLabel } from "@/lib/application-status";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

type RequiredQuestion = {
  field?: string;
  prompt?: string;
  evidence?: unknown;
};

function requiredQuestions(value: unknown): RequiredQuestion[] {
  return Array.isArray(value) ? value.filter((item): item is RequiredQuestion => Boolean(item) && typeof item === "object") : [];
}

function handoffFromDraft(value: unknown, fallbackUrl: string) {
  const question = requiredQuestions(value).find((item) => item.field === "login_handoff");
  if (!question?.evidence || typeof question.evidence !== "object") return null;
  const evidence = question.evidence as { handoff?: unknown; portal?: unknown; reachedUrl?: unknown };
  const handoff = typeof evidence.handoff === "object" && evidence.handoff ? evidence.handoff as { kind?: unknown; portal?: unknown; url?: unknown; reason?: unknown } : null;
  if (handoff?.kind !== "portal_login") return null;
  return {
    portal: typeof handoff.portal === "string" ? handoff.portal : typeof evidence.portal === "string" ? evidence.portal : "job portal",
    url: typeof handoff.url === "string" && handoff.url ? handoff.url : typeof evidence.reachedUrl === "string" && evidence.reachedUrl ? evidence.reachedUrl : fallbackUrl,
    reason: typeof handoff.reason === "string" ? handoff.reason : "The portal needs a sign-in step before CareerPilot can continue."
  };
}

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
            <article id={`draft-${draft.id}`} key={draft.id} className="glass-panel scroll-mt-40 p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="font-semibold text-ink">{draft.job_listing.job_title}</p>
                  <p className="text-sm text-slate-600">{draft.job_listing.company_name} - {draft.job_listing.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge value={draft.status} />
                    <StatusBadge value={draft.job_listing.application_method} />
                  </div>
                  <p className="mt-3 text-sm text-slate-600">Needs: {draft.missing_fields.map(friendlyFieldLabel).join(", ") || "None"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <Link href={`/jobs/${draft.job_listing_id}`} className="rounded-full border border-line bg-white px-3 py-2 text-xs font-semibold text-brand hover:bg-field">
                    View job
                  </Link>
                  <DraftRemoveButton draftId={draft.id} jobTitle={draft.job_listing.job_title} />
                </div>
              </div>
              {(() => {
                const handoff = handoffFromDraft(draft.required_questions, draft.job_listing.job_url);
                if (draft.status === "pending_user_input" && handoff) {
                  return (
                    <PortalLoginHandoff
                      draftId={draft.id}
                      jobId={draft.job_listing_id}
                      jobTitle={draft.job_listing.job_title}
                      company={draft.job_listing.company_name}
                      portal={handoff.portal}
                      handoffUrl={handoff.url}
                      reason={handoff.reason}
                    />
                  );
                }
                if (draft.status === "completed") return <Link href={`/autopilot?jobIds=${encodeURIComponent(draft.job_listing_id)}#approve-batch`} className="mt-4 inline-block font-semibold text-brand">Continue this application in Autopilot</Link>;
                return draft.status === "pending_user_input" && draft.missing_fields.length ? <DraftAnswerForm draftId={draft.id} missingFields={draft.missing_fields} questions={requiredQuestions(draft.required_questions)} /> : null;
              })()}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No drafts" />
      )}
    </div>
  );
}
