import Link from "next/link";
import { AlertTriangle, Bot, CheckCircle2, Database, FileCheck2, Moon, PauseCircle, SearchCheck, ShieldCheck, Sparkles, Workflow, XCircle } from "lucide-react";
import { AutopilotAuthorizeForm, AutopilotSettingsForm } from "@/components/autopilot-controls";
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

const agentPipeline = [
  {
    icon: Database,
    title: "Profile agent",
    text: "Reads the resume, asks knockout questions once, and keeps salary, sponsorship, location, and reusable answers ready."
  },
  {
    icon: SearchCheck,
    title: "Scout agent",
    text: "Filters titles, locations, portals, match score, seniority, and run limits before a job can enter the overnight queue."
  },
  {
    icon: Sparkles,
    title: "Tailor agent",
    text: "Generates the strict resume format and optional cover letter from the saved profile plus each job description."
  },
  {
    icon: Bot,
    title: "Apply agent",
    text: "Can prefill known fields in a connected browser runner, use configured non-sensitive fallbacks, and pause on exceptions."
  },
  {
    icon: FileCheck2,
    title: "Receipt agent",
    text: "Records a job as applied only with portal confirmation evidence, then emails the CareerPilot receipt."
  },
  {
    icon: Workflow,
    title: "Learning loop",
    text: "Drafts, missing fields, and failed attempts feed back into the profile so the next run needs less user input."
  }
];

const blockedPatterns = [
  "No fake identity or burner account creation.",
  "No CAPTCHA, OTP, or security-control bypassing.",
  "No marking a job as applied without external portal evidence.",
  "No unlimited mass spam; match score and daily caps stay enforced."
];

export default async function AutopilotPage() {
  const user = await requirePageUser();
  const plan = await getAutopilotPlan(user.id);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-lg border border-white/60 bg-[#111b18] text-white shadow-sm">
        <div className="grid gap-6 p-5 lg:grid-cols-[1.1fr_0.9fr] lg:p-7">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100">
              <Moon aria-hidden="true" className="h-4 w-4" />
              Sleep mode
            </div>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-normal">Apply while the user sleeps, wake only for exceptions.</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-white/72">
              Autopilot is designed for one batch confirmation. A connected browser runner can attempt jobs that match the saved rules and answers, use fallback values for non-sensitive unknowns, then stop for sponsorship, legal attestations, login, OTP, CAPTCHA, or blocked portals.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-white/12 bg-white/8 p-3">
              <p className="text-2xl font-semibold">{plan.totals.ready}</p>
              <p className="mt-1 text-xs text-white/68">Ready</p>
            </div>
            <div className="rounded-lg border border-white/12 bg-white/8 p-3">
              <p className="text-2xl font-semibold">{plan.totals.attemptable}</p>
              <p className="mt-1 text-xs text-white/68">Attemptable</p>
            </div>
            <div className="rounded-lg border border-white/12 bg-white/8 p-3">
              <p className="text-2xl font-semibold">{plan.totals.needsSetup}</p>
              <p className="mt-1 text-xs text-white/68">Needs setup</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="rounded-lg border border-white/60 bg-white/78 p-5 shadow-sm backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Agent operating model</p>
          <h2 className="mt-2 text-xl font-semibold text-ink">Best parts of job agents, without the risky parts.</h2>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
            CareerPilot follows a specialist-agent flow: profile first, then scouting, matching, tailoring, controlled browser execution, proof-backed tracking, and a feedback loop that reduces repeated questions over time.
          </p>
          <div className="mt-5 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {agentPipeline.map((agent) => {
              const Icon = agent.icon;
              return (
                <article key={agent.title} className="rounded-lg border border-line bg-white p-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#13231f] text-white">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h3 className="font-semibold text-ink">{agent.title}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{agent.text}</p>
                </article>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-white/60 bg-[#fff8ef] p-5 shadow-sm">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[#e98049] text-white">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-xl font-semibold text-ink">Bad automation removed</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            High-volume black-box bots create bad applications and weak proof. Autopilot keeps speed, but stops where identity, legality, or portal trust matters.
          </p>
          <ul className="mt-4 space-y-3">
            {blockedPatterns.map((pattern) => (
              <li key={pattern} className="flex items-start gap-2 text-sm leading-6 text-slate-700">
                <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" />
                <span>{pattern}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[0.92fr_1.08fr]">
        <div className="space-y-5">
          <AutopilotSettingsForm rules={plan.rules} />
          <AutopilotAuthorizeForm defaultAuthorization={plan.rules.batchAuthorizationText} />
        </div>

        <section className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-ink">Tonight's Queue</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Selected jobs are capped at {plan.rules.maxJobsPerRun} per run and filtered at {plan.rules.minAtsScore}% ATS minimum.
              </p>
            </div>
            <Link href="/jobs/selected" className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
              Selected jobs
            </Link>
          </div>

          {plan.items.length ? (
            <div className="mt-5 space-y-3">
              {plan.items.map((item) => (
                <article key={item.id} className="rounded-lg border border-line bg-white p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <Link href={`/jobs/${item.id}`} className="font-semibold text-ink hover:text-brand">
                        {item.title}
                      </Link>
                      <p className="text-sm text-slate-600">{item.company} - {item.location ?? "Location not listed"}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-md border border-line bg-field px-2 py-1 font-semibold text-slate-600">{item.method.replace(/_/g, " ")}</span>
                        <span className="rounded-md border border-line bg-field px-2 py-1 font-semibold text-slate-600">{item.score}% ATS</span>
                      </div>
                    </div>
                    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(item.status)}`}>
                      <StatusIcon status={item.status} />
                      {item.status.replace(/_/g, " ")}
                    </span>
                  </div>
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
                    <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                      Fallback answers: {item.fallbackAnswers.map((answer) => `${answer.field.replace(/_/g, " ")} = ${answer.value}`).join("; ")}
                    </div>
                  ) : null}
                  <p className="mt-3 text-xs leading-5 text-slate-500">{item.supportMessage}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border border-dashed border-line bg-field p-5 text-sm text-slate-600">
              Select jobs first, then Autopilot can classify what it can attempt overnight.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
