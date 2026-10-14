import Link from "next/link";
import { AlertTriangle, CheckCircle2, MonitorPlay, PauseCircle } from "lucide-react";
import { AutopilotMissingInfoForm } from "@/components/autopilot-missing-info-form";
import { AutopilotQueueRemoveButton } from "@/components/autopilot-queue-remove-button";
import { AccountConnectionPanel, AutopilotAuthorizeForm, AutopilotSettingsForm } from "@/components/autopilot-controls";
import { getAutopilotPlan } from "@/lib/autopilot";
import { requirePageUser } from "@/lib/page-auth";

function statusTone(status: string) {
  if (status === "ready_for_overnight") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "attempt_with_pause_rules") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-rose-200 bg-rose-50 text-rose-800";
}

function StatusIcon({ status }: { status: string }) {
  if (status === "ready_for_overnight") return <CheckCircle2 aria-hidden="true" className="h-4 w-4" />;
  if (status === "attempt_with_pause_rules") return <PauseCircle aria-hidden="true" className="h-4 w-4" />;
  return <AlertTriangle aria-hidden="true" className="h-4 w-4" />;
}

export default async function AutopilotPage() {
  const user = await requirePageUser();
  const plan = await getAutopilotPlan(user.id);
  const savedConnectionCount = Object.values(plan.rules.connectedAccounts ?? {}).filter((account) => account?.status === "connected").length;
  const connectedAccountCount = savedConnectionCount || (plan.rules.linkedInAccessConfirmed ? 1 : 0);

  return (
    <div className="space-y-6">
      <section className="glass-panel overflow-hidden text-ink">
        <div className="grid gap-6 p-5 lg:grid-cols-[1.1fr_0.9fr] lg:p-7">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">
              <MonitorPlay aria-hidden="true" className="h-4 w-4" />
              Chrome batch mode
            </div>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-normal">Apply to your selected jobs with Chrome.</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
              Connect the job accounts once, approve the batch, and CareerPilot works through matching jobs with your saved resume, profile, and reusable answers. It pauses when a site needs you.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/65 bg-white/62 p-3 backdrop-blur-xl">
              <p className="text-2xl font-semibold">{plan.totals.ready}</p>
              <p className="mt-1 text-xs text-slate-600">Ready</p>
            </div>
            <div className="rounded-2xl border border-white/65 bg-white/62 p-3 backdrop-blur-xl">
              <p className="text-2xl font-semibold">{plan.totals.attemptable}</p>
              <p className="mt-1 text-xs text-slate-600">Attemptable</p>
            </div>
            <div className="rounded-2xl border border-white/65 bg-white/62 p-3 backdrop-blur-xl">
              <p className="text-2xl font-semibold">{plan.totals.needsSetup}</p>
              <p className="mt-1 text-xs text-slate-600">Needs setup</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[0.92fr_1.08fr]">
        <div className="space-y-5">
          <AccountConnectionPanel rules={plan.rules} />
          <AutopilotSettingsForm rules={plan.rules} />
          <AutopilotAuthorizeForm
            defaultAuthorization={plan.rules.batchAuthorizationText}
            attemptableJobs={plan.totals.inRunLimit}
            needsSetupJobs={plan.totals.needsSetup}
            connectedAccountCount={connectedAccountCount}
          />
        </div>

        <section className="glass-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-ink">Application Queue</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Selected jobs are capped at {plan.rules.maxJobsPerRun} per run. Open a job to read the description, fix missing information, or generate its resume.
              </p>
            </div>
            <Link href="/jobs/selected" className="focus-ring glass-secondary px-3 py-2 text-sm font-semibold hover:bg-white">
              Selected jobs
            </Link>
          </div>

          {plan.items.length ? (
            <div className="mt-5 space-y-3">
              {plan.items.map((item) => (
                <article key={item.id} className="rounded-2xl border border-white/65 bg-white/64 p-4 shadow-sm backdrop-blur-xl">
                  <details>
                    <summary className="cursor-pointer list-none">
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div>
                          <p className="font-semibold text-ink hover:text-brand">{item.title}</p>
                          <p className="text-sm text-slate-600">{item.company} - {item.location ?? "Location not listed"}</p>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            <span className="rounded-md border border-line bg-field px-2 py-1 font-semibold text-slate-600">{item.method.replace(/_/g, " ")}</span>
                            <span className="rounded-md border border-line bg-field px-2 py-1 font-semibold text-slate-600">{item.score}% ATS estimate</span>
                            <span className="rounded-md border border-line bg-field px-2 py-1 font-semibold text-slate-600">Resume {item.resumeId ? "ready" : "needed"}</span>
                          </div>
                        </div>
                        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(item.status)}`}>
                          <StatusIcon status={item.status} />
                          {item.status === "ready_for_overnight" ? "ready" : item.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    </summary>
                    <div className="mt-4 rounded-2xl border border-white/65 bg-white/56 p-3 text-sm leading-6 text-slate-700 backdrop-blur-xl">
                      <p className="whitespace-pre-wrap">{item.description}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href={`/jobs/${item.id}`} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                          Full job page
                        </Link>
                        <Link href="/jobs/selected" className="focus-ring glass-primary px-3 py-2 text-xs font-semibold hover:brightness-105">
                          Generate or download resume
                        </Link>
                        <Link href="/profile" className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                          Fill profile info
                        </Link>
                      </div>
                      {item.missingFields.length ? <AutopilotMissingInfoForm fields={item.missingFields} /> : null}
                    </div>
                  </details>
                  <AutopilotQueueRemoveButton jobId={item.id} jobTitle={item.title} />
                  {item.blockers.length ? (
                    <ul className="mt-3 space-y-1 text-sm text-rose-700">
                      {item.blockers.map((blocker) => <li key={blocker}>- {blocker}</li>)}
                    </ul>
                  ) : null}
                  {item.cautions.length ? (
                    <ul className="mt-3 space-y-1 text-sm text-amber-700">
                      {item.cautions.map((caution) => <li key={caution}>- {caution}</li>)}
                    </ul>
                  ) : null}
                  {item.fallbackAnswers.length ? (
                    <details className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                      <summary className="cursor-pointer font-semibold">Best-guess answers will be emailed after batch approval</summary>
                      <ul className="mt-2 space-y-1">
                        {item.fallbackAnswers.map((answer) => (
                          <li key={`${item.id}-${answer.field}`}>{answer.field.replace(/_/g, " ")}: {answer.value}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <p className="mt-3 text-xs leading-5 text-slate-500">{item.supportMessage}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border border-dashed border-line bg-field p-5 text-sm text-slate-600">
              Select jobs first, then Autopilot will show which applications it can attempt with Chrome.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
