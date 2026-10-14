import Link from "next/link";
import { AutopilotMissingInfoForm } from "@/components/autopilot-missing-info-form";
import { AutopilotQueueRemoveButton } from "@/components/autopilot-queue-remove-button";
import { AccountConnectionPanel, AutopilotAuthorizeForm, AutopilotSettingsForm } from "@/components/autopilot-controls";
import { getAutopilotPlan } from "@/lib/autopilot";
import { requirePageUser } from "@/lib/page-auth";

type QueueItem = Awaited<ReturnType<typeof getAutopilotPlan>>["items"][number];

function QueueRow({ item }: { item: QueueItem }) {
  const blocked = item.blockers.length > 0 || item.status === "needs_setup";
  return (
    <article className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/jobs/${item.id}`} className="focus-ring font-semibold text-ink hover:underline">{item.title}</Link>
          <p className="mt-1 text-sm text-slate-600">{item.company} · {item.location ?? "Location not listed"}</p>
        </div>
        <span className={`text-xs font-semibold ${blocked ? "text-amber-800" : "text-emerald-800"}`}>{blocked ? "Needs attention" : item.status === "ready_for_overnight" ? "Ready" : "May need input"}</span>
      </div>
      {blocked && item.blockers.length ? <p className="mt-2 text-sm text-amber-800">{item.blockers[0]}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <Link href={item.resumeId ? `/resumes/${item.resumeId}` : `/jobs/${item.id}`} className="focus-ring font-semibold text-blue-700 hover:underline">{item.resumeId ? "Review resume" : "Prepare resume"}</Link>
      </div>
      <details id={`job-details-${item.id}`} className="mt-3">
        <summary className="focus-ring cursor-pointer text-sm text-slate-600">{blocked ? "Resolve issues and view details" : "Job details and options"}</summary>
        <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">
          <p>{item.method.replace(/_/g, " ")} · {item.score}% ATS estimate · Resume {item.resumeId ? "ready" : "needed"}</p>
          {item.blockers.length ? <ul className="list-disc space-y-1 pl-5 text-amber-800">{item.blockers.map((text) => <li key={text}>{text}</li>)}</ul> : null}
          {item.missingFields.length ? <AutopilotMissingInfoForm fields={item.missingFields} /> : null}
          {item.cautions.length ? <ul className="list-disc space-y-1 pl-5">{item.cautions.map((text) => <li key={text}>{text}</li>)}</ul> : null}
          <p>{item.supportMessage}</p>
          <details><summary className="cursor-pointer font-medium">Job description</summary><p className="mt-2 whitespace-pre-wrap">{item.description}</p></details>
          {item.fallbackAnswers.length ? <details><summary className="cursor-pointer font-medium">Review suggested answers</summary><ul className="mt-2">{item.fallbackAnswers.map((answer) => <li key={answer.field}>{answer.field.replace(/_/g, " ")}: {answer.value}</li>)}</ul></details> : null}
          <Link href="/profile" className="focus-ring inline-block font-medium text-blue-700">Edit profile information</Link>
          <AutopilotQueueRemoveButton jobId={item.id} jobTitle={item.title} />
        </div>
      </details>
    </article>
  );
}

export default async function AutopilotPage() {
  const user = await requirePageUser();
  const plan = await getAutopilotPlan(user.id);
  const savedConnectionCount = Object.values(plan.rules.connectedAccounts ?? {}).filter((account) => account?.status === "connected").length;
  const connectedAccountCount = savedConnectionCount || (plan.rules.linkedInAccessConfirmed ? 1 : 0);
  const needsAttention = plan.items.filter((item) => item.blockers.length > 0 || item.status === "needs_setup");
  const queued = plan.items.filter((item) => !needsAttention.includes(item));
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold text-ink">Your application queue</h1>
        <p className="mt-2 text-sm text-slate-600">{plan.totals.inRunLimit} eligible for this batch · {needsAttention.length} need attention. Keep Chrome open while applications run.</p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {needsAttention.length ? <section className="rounded-xl border border-amber-200 bg-white p-5" aria-labelledby="attention-heading">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 id="attention-heading" className="text-lg font-semibold text-ink">Needs your attention</h2><Link href="/drafts" className="focus-ring text-sm font-medium text-blue-700">Answer paused applications</Link></div>
            <div className="divide-y divide-slate-200">{needsAttention.map((item) => <QueueRow key={item.id} item={item} />)}</div>
          </section> : null}
          <section className="rounded-xl border border-line bg-white p-5" aria-labelledby="queue-heading">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 id="queue-heading" className="text-lg font-semibold text-ink">Selected jobs</h2><Link href="/jobs/selected" className="focus-ring text-sm font-medium text-blue-700">Manage selection</Link></div>
            {queued.length ? <div className="divide-y divide-slate-200">{queued.map((item) => <QueueRow key={item.id} item={item} />)}</div> : <div className="py-8 text-center"><p className="text-sm text-slate-600">{needsAttention.length ? "Resolve the issues above to prepare your queue." : "Your queue is empty. Choose a few jobs to get started."}</p><Link href="/jobs/search" className="focus-ring mt-4 inline-block font-medium text-blue-700">Find jobs</Link></div>}
          </section>
        </div>
        <aside className="order-first space-y-4 lg:order-last" aria-label="Batch controls">
          <AutopilotAuthorizeForm defaultAuthorization={plan.rules.batchAuthorizationText} attemptableJobs={plan.totals.inRunLimit} needsSetupJobs={plan.totals.needsSetup} connectedAccountCount={connectedAccountCount} />
          <AutopilotSettingsForm rules={plan.rules} />
          <details className="rounded-xl border border-line bg-white p-4"><summary className="focus-ring cursor-pointer font-semibold text-ink">Accounts &amp; Chrome setup <span className="ml-1 text-xs font-normal text-slate-500">({connectedAccountCount} connected)</span></summary><div className="mt-4"><AccountConnectionPanel rules={plan.rules} /></div></details>
          <Link href="/drafts" className="focus-ring block px-1 text-sm font-medium text-blue-700">Review paused applications →</Link>
        </aside>
      </div>
    </div>
  );
}
