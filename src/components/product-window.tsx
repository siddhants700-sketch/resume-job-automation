import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

const batchJobs = [
  {
    role: "Senior Workflow Engineer",
    company: "BrightPath Software",
    badge: "Easy Apply",
    badgeClass: "bg-[#e8f0fe] text-[#0066cc]",
    match: 92,
    status: "applied" as const
  },
  {
    role: "Platform Engineer",
    company: "Harbor Health Tech",
    badge: "Company Portal",
    badgeClass: "bg-[#f5f5f7] text-[#1d1d1f]",
    match: 87,
    status: "working" as const
  },
  {
    role: "Internal Tools Engineer",
    company: "Northwind Financial",
    badge: "Company Portal",
    badgeClass: "bg-[#f5f5f7] text-[#1d1d1f]",
    match: 81,
    status: "queued" as const
  }
];

function StatusChip({ status }: { status: "applied" | "working" | "queued" }) {
  if (status === "applied") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f8ef] px-3 py-1 text-xs font-medium text-[#1d7a46]">
        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> Applied
      </span>
    );
  }
  if (status === "working") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff4e0] px-3 py-1 text-xs font-medium text-[#9a6200]">
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5" /> Applying
      </span>
    );
  }
  return <span className="inline-flex items-center rounded-full bg-[#f5f5f7] px-3 py-1 text-xs font-medium text-[#6e6e73]">Queued</span>;
}

export function ProductWindow() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-4xl select-none">
      <div className="absolute -inset-x-10 top-10 -z-10 h-[80%] rounded-[48px] bg-[radial-gradient(60%_60%_at_50%_40%,rgba(0,113,227,0.10),rgba(50,215,75,0.06)_55%,transparent_75%)] blur-2xl" />

      <div className="overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-[0_30px_90px_rgba(0,0,0,0.12)]">
        <div className="relative flex items-center border-b border-black/[0.06] px-5 py-3.5">
          <span className="flex gap-2">
            <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
            <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
            <span className="h-3 w-3 rounded-full bg-[#28c840]" />
          </span>
          <span className="absolute left-1/2 -translate-x-1/2 rounded-full bg-[#f5f5f7] px-4 py-1 text-xs font-medium text-[#6e6e73]">
            careerpilot — autopilot
          </span>
        </div>

        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#1d1d1f]">Tonight&apos;s batch</p>
              <p className="mt-0.5 text-sm text-[#6e6e73]">3 approved jobs · tailored resumes attached</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 py-1.5 text-xs font-medium text-white">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" /> Approved by you
            </span>
          </div>

          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#f5f5f7]">
            <div className="h-full w-2/3 rounded-full bg-[#0071e3]" />
          </div>

          <div className="mt-5 divide-y divide-black/[0.05] rounded-xl border border-black/[0.07]">
            {batchJobs.map((job) => (
              <div key={job.company} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1d1d1f]">{job.role}</p>
                  <p className="mt-0.5 truncate text-xs text-[#6e6e73]">{job.company}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className={`hidden rounded-full px-3 py-1 text-xs font-medium sm:inline-flex ${job.badgeClass}`}>{job.badge}</span>
                  <span className="hidden items-center gap-1.5 text-xs font-medium text-[#6e6e73] md:inline-flex">
                    <span className="h-1 w-14 overflow-hidden rounded-full bg-[#ececf0]">
                      <span className="block h-full rounded-full bg-[#1d7a46]" style={{ width: `${job.match}%` }} />
                    </span>
                    {job.match}%
                  </span>
                  <StatusChip status={job.status} />
                </div>
              </div>
            ))}
          </div>

          <p className="mt-4 text-center text-xs text-[#86868b]">
            Receipts emailed after every submission · pauses when your input is needed
          </p>
        </div>
      </div>
    </div>
  );
}
