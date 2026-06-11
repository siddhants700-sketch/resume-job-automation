import { BadgeCheck, CheckCircle2, FileText, Loader2, Mail, ShieldCheck, Zap } from "lucide-react";

const showcaseJobs = [
  {
    company: "BrightPath Software",
    role: "Senior Workflow Engineer",
    badge: "LinkedIn Easy Apply",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    match: 92,
    status: "applied" as const
  },
  {
    company: "Harbor Health Tech",
    role: "Platform Engineer",
    badge: "Company portal",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    match: 87,
    status: "working" as const
  },
  {
    company: "Northwind Financial",
    role: "Internal Tools Engineer",
    badge: "Workday portal",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    match: 81,
    status: "queued" as const
  }
];

function StatusChip({ status }: { status: "applied" | "working" | "queued" }) {
  if (status === "applied") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> Applied
      </span>
    );
  }
  if (status === "working") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> Applying
      </span>
    );
  }
  return <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">Queued</span>;
}

export function HeroShowcase() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[560px] select-none">
      <div className="absolute -left-16 -top-12 h-64 w-64 rounded-full bg-[#70f0c7]/35 blur-3xl" />
      <div className="absolute -right-10 top-24 h-72 w-72 rounded-full bg-[#7bd3ff]/30 blur-3xl" />
      <div className="absolute -bottom-10 left-1/3 h-52 w-52 rounded-full bg-[#e5a23b]/20 blur-3xl" />

      <div className="relative rounded-2xl border border-white/80 bg-white/90 shadow-[0_36px_110px_rgba(18,27,26,0.18)] backdrop-blur-2xl">
        <div className="flex items-center gap-2 border-b border-line/70 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#f2b8b5]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#f5d8a4]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#a8e3cd]" />
          <span className="ml-3 truncate rounded-full bg-field px-3 py-1 text-[11px] font-semibold text-slate-500">
            careerpilot · autopilot batch
          </span>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Tonight&apos;s batch</p>
              <p className="mt-1 text-sm font-semibold text-ink">3 approved jobs · resumes attached</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#13231f] px-3 py-1.5 text-[11px] font-semibold text-white">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#a7f5dc]" /> You approved
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
            <div className="h-full w-[66%] rounded-full bg-[linear-gradient(90deg,#12705d,#70f0c7)]" />
          </div>

          <div className="space-y-2.5">
            {showcaseJobs.map((job) => (
              <div key={job.company} className="rounded-xl border border-line/80 bg-white px-3.5 py-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{job.role}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{job.company}</p>
                  </div>
                  <StatusChip status={job.status} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-4 ${job.badgeClass}`}>
                    {job.badge}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                      <span className="block h-full rounded-full bg-[#12705d]" style={{ width: `${job.match}%` }} />
                    </span>
                    {job.match}% match
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="hero-float absolute -right-3 -top-9 w-[210px] rounded-2xl border border-white/20 bg-[#101716] p-4 text-white shadow-[0_28px_80px_rgba(0,0,0,0.35)] sm:-right-8">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a7f5dc]">Tailored resume</span>
          <FileText aria-hidden="true" className="h-4 w-4 text-[#a7f5dc]" />
        </div>
        <p className="mt-3 text-3xl font-semibold">92%</p>
        <p className="mt-1 text-[11px] leading-4 text-white/70">ATS match, built only from your saved profile facts.</p>
      </div>

      <div className="hero-float-delayed absolute -bottom-8 -left-3 w-[230px] rounded-2xl border border-[#a8dec9] bg-[#eafcf4] p-4 shadow-[0_24px_70px_rgba(18,112,93,0.22)] sm:-left-8">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#12705d] text-white">
            <BadgeCheck aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-ink">Application receipt</p>
            <p className="text-[10px] font-semibold text-[#48655e]">CP-LI-2026-0611</p>
          </div>
        </div>
        <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#245f54]">
          <Mail aria-hidden="true" className="h-3.5 w-3.5" /> Confirmation emailed to you
        </p>
      </div>

      <div className="hero-float absolute -top-5 left-6 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-sky-700 shadow-md">
        <Zap aria-hidden="true" className="h-3.5 w-3.5" /> Easy Apply detected
      </div>
    </div>
  );
}
