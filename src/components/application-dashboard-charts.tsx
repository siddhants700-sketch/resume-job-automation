"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ClipboardList, ExternalLink, Gauge, Search } from "lucide-react";

type Outcome = {
  key: "all" | "submitted" | "needs_user_info" | "failed";
  label: string;
  value: number;
  href: string;
  tone: "neutral" | "good" | "warn" | "bad";
};

type MethodCount = {
  key: string;
  label: string;
  value: number;
};

type TrendPoint = {
  label: string;
  applied: number;
  needsInput: number;
  unable: number;
};

type ApplicationRow = {
  id: string;
  title: string;
  company: string;
  location: string;
  status: "submitted" | "needs_user_info" | "failed";
  statusLabel: string;
  method: string;
  reason: string;
  jobHref: string;
  inputHref?: string;
  resumeHref?: string;
  siteUrl: string;
};

const toneClasses = {
  neutral: "border-white/65 bg-white/64 text-ink",
  good: "border-emerald-200/80 bg-emerald-50/85 text-emerald-950",
  warn: "border-amber-200/80 bg-amber-50/85 text-amber-950",
  bad: "border-rose-200/80 bg-rose-50/85 text-rose-950"
};

const statusPills = {
  submitted: "border-emerald-200 bg-emerald-50 text-emerald-800",
  needs_user_info: "border-amber-200 bg-amber-50 text-amber-800",
  failed: "border-rose-200 bg-rose-50 text-rose-800"
};

function formatMethod(value: string) {
  return value.replace(/_/g, " ");
}

export function ApplicationDashboardCharts({
  outcomes,
  methods,
  trend,
  rows
}: {
  outcomes: Outcome[];
  methods: MethodCount[];
  trend: TrendPoint[];
  rows: ApplicationRow[];
}) {
  const router = useRouter();
  const [activeStatus, setActiveStatus] = useState<Outcome["key"]>("all");
  const total = outcomes.find((outcome) => outcome.key === "all")?.value ?? 0;
  const maxMethod = Math.max(1, ...methods.map((item) => item.value));
  const maxTrend = Math.max(1, ...trend.map((item) => item.applied + item.needsInput + item.unable));
  const filteredRows = useMemo(
    () => rows.filter((row) => activeStatus === "all" || row.status === activeStatus),
    [activeStatus, rows]
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-4">
        {outcomes.map((outcome) => {
          const Icon = outcome.key === "submitted" ? CheckCircle2 : outcome.key === "needs_user_info" ? ClipboardList : outcome.key === "failed" ? AlertTriangle : Gauge;
          const active = activeStatus === outcome.key;
          return (
            <div
              key={outcome.key}
              className={`rounded-2xl border p-4 text-left shadow-sm backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-md ${toneClasses[outcome.tone]} ${active ? "ring-2 ring-[#0071e3]/35" : ""}`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveStatus(outcome.key);
                  if (outcome.key === "needs_user_info" && outcome.value > 0) router.push(outcome.href);
                }}
                className="focus-ring block w-full rounded-xl text-left"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">{outcome.label}</span>
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="mt-3 block text-3xl font-semibold">{outcome.value}</span>
              </button>
              <Link href={outcome.href} className="mt-3 inline-flex text-xs font-semibold text-[#0071e3] hover:underline">
                {outcome.key === "needs_user_info" ? "Answer now" : "Open"}
              </Link>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="glass-panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Application chart</p>
              <h2 className="mt-2 text-xl font-semibold text-ink">Outcomes by day</h2>
            </div>
            <p className="rounded-full border border-white/65 bg-white/70 px-3 py-1 text-xs font-semibold text-slate-600">{total} attempted</p>
          </div>
          <div className="mt-5 flex h-52 items-end gap-2 rounded-2xl border border-white/65 bg-white/48 p-4 backdrop-blur-xl">
            {trend.map((point) => {
              const appliedHeight = Math.max(4, Math.round((point.applied / maxTrend) * 170));
              const inputHeight = Math.max(point.needsInput ? 4 : 0, Math.round((point.needsInput / maxTrend) * 170));
              const unableHeight = Math.max(point.unable ? 4 : 0, Math.round((point.unable / maxTrend) * 170));
              return (
                <button
                  key={point.label}
                  type="button"
                  className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                  title={`${point.label}: ${point.applied} applied, ${point.needsInput} need input, ${point.unable} unable`}
                >
                  <span className="flex w-full max-w-10 flex-col justify-end overflow-hidden rounded-t-xl bg-slate-100 shadow-inner">
                    <span className="block bg-rose-400/80 transition group-hover:bg-rose-500" style={{ height: unableHeight }} />
                    <span className="block bg-amber-400/90 transition group-hover:bg-amber-500" style={{ height: inputHeight }} />
                    <span className="block bg-emerald-500/90 transition group-hover:bg-emerald-600" style={{ height: appliedHeight }} />
                  </span>
                  <span className="truncate text-[11px] font-semibold text-slate-500">{point.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Applied</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Needs input</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Unable</span>
          </div>
        </section>

        <section className="glass-panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Portal mix</p>
              <h2 className="mt-2 text-xl font-semibold text-ink">Where attempts happened</h2>
            </div>
            <Search aria-hidden="true" className="h-5 w-5 text-[#0071e3]" />
          </div>
          <div className="mt-5 space-y-3">
            {methods.length ? methods.map((method) => (
              <div key={method.key} className="rounded-2xl border border-white/65 bg-white/56 p-3 backdrop-blur-xl">
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <p className="font-semibold capitalize text-ink">{method.label}</p>
                  <p className="font-semibold text-slate-600">{method.value}</p>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-200/80">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,#0071e3,#8fd7c2)]" style={{ width: `${Math.max(6, Math.round((method.value / maxMethod) * 100))}%` }} />
                </div>
              </div>
            )) : <p className="rounded-2xl border border-dashed border-line bg-white/50 p-5 text-sm text-slate-600">No application attempts yet.</p>}
          </div>
        </section>
      </div>

      <section className="glass-panel p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Action list</p>
            <h2 className="mt-2 text-xl font-semibold text-ink">Recent application results</h2>
            <p className="mt-1 text-sm text-slate-600">Click Needs input to answer the question; failed jobs stay here without sending an email.</p>
          </div>
          <Link href="/applications/applied" className="focus-ring glass-secondary inline-flex w-fit items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-white">
            All records
          </Link>
        </div>
        <div className="mt-5 space-y-3">
          {filteredRows.length ? filteredRows.map((row) => (
            <article key={row.id} className="rounded-2xl border border-white/65 bg-white/64 p-4 shadow-sm backdrop-blur-xl">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{row.title}</p>
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusPills[row.status]}`}>{row.statusLabel}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{row.company} - {row.location}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{row.reason}</p>
                  <p className="mt-1 text-xs font-semibold capitalize text-slate-500">{formatMethod(row.method)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {row.inputHref ? (
                    <Link href={row.inputHref} className="focus-ring glass-primary px-3 py-2 text-xs font-semibold hover:brightness-105">
                      Give input
                    </Link>
                  ) : null}
                  <Link href={row.jobHref} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                    Job
                  </Link>
                  {row.resumeHref ? (
                    <Link href={row.resumeHref} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                      Resume
                    </Link>
                  ) : null}
                  <a href={row.siteUrl} target="_blank" rel="noreferrer" className="focus-ring glass-secondary inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold hover:bg-white">
                    Site
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </article>
          )) : (
            <p className="rounded-2xl border border-dashed border-line bg-white/50 p-5 text-sm text-slate-600">No records match this filter yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
