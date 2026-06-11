"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, FileText, LoaderCircle, MapPin, Radar, Search, Send, ShieldCheck, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { DemoAccessButton } from "@/components/demo-access-button";

type DemoStage = "search" | "results" | "resume" | "review";

const jobs = [
  { id: "brightpath", company: "BrightPath Software", title: "Senior Workflow Engineer", location: "Remote, US", score: 92, salary: "$145k-$175k", source: "Sample company site" },
  { id: "harbor", company: "Harbor Health Tech", title: "Senior Software Engineer, Platform", location: "Remote, US", score: 87, salary: "$138k-$168k", source: "Sample Greenhouse board" },
  { id: "northwind", company: "Northwind Financial", title: "Senior Engineer, Internal Tools", location: "Chicago, IL", score: 81, salary: "$132k-$160k", source: "Sample Workday portal" }
];

const steps = [
  { id: "search", label: "Search", icon: Search },
  { id: "results", label: "Select", icon: Radar },
  { id: "resume", label: "Resume", icon: FileText },
  { id: "review", label: "Review", icon: Send }
] as const;

export function ProductDemo({ workspaceEnabled }: { workspaceEnabled: boolean }) {
  const [stage, setStage] = useState<DemoStage>("search");
  const [selectedJob, setSelectedJob] = useState("brightpath");
  const [loading, setLoading] = useState(false);
  const selected = jobs.find((job) => job.id === selectedJob) ?? jobs[0];
  const stageIndex = steps.findIndex((step) => step.id === stage);

  function advance(next: DemoStage, delay: number) {
    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      setStage(next);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, delay);
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#f4fbf7_0%,#edf7ff_48%,#fff5e8_100%)] text-ink">
      <header className="border-b border-white/80 bg-white/72 px-4 py-4 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
            <BrandMark className="h-9 w-9" />
            CAREERPILOT
          </Link>
          <Link href="/" className="focus-ring inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-field">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </div>
      </header>

      <section className="border-b border-white/80 px-4 py-7 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Guided product demo</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-normal sm:text-4xl">From search to application review</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">This sample flow uses a completed software-engineer profile and safe example jobs. It never submits an external application.</p>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-white bg-white/84 p-1 shadow-sm">
              {steps.map((step, index) => {
                const Icon = step.icon;
                const active = step.id === stage;
                const complete = index < stageIndex;
                return (
                  <div key={step.id} className={`flex min-w-[68px] flex-col items-center gap-1 rounded-md px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] ${active ? "bg-[#13231f] text-white" : complete ? "bg-[#daf8ec] text-[#155c4e]" : "text-slate-500"}`}>
                    {complete ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    {step.label}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-6xl">
          {stage === "search" ? (
            <div className="grid gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 1</p>
                <h2 className="mt-2 text-3xl font-semibold">Define the search</h2>
                <p className="mt-3 text-sm leading-6 text-slate-600">CareerPilot combines the role and filters with the saved profile before ranking results.</p>
              </div>
              <form onSubmit={(event) => { event.preventDefault(); advance("results", 650); }} className="rounded-lg border border-line bg-white p-5 shadow-[0_24px_70px_rgba(18,27,26,0.10)]">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2"><span className="text-sm font-semibold text-slate-700">Job title</span><input readOnly value="Senior Software Engineer" className="mt-1 w-full rounded-md border border-line bg-field px-3 py-2 text-ink" /></label>
                  <label className="block"><span className="text-sm font-semibold text-slate-700">Location</span><input readOnly value="Remote, US" className="mt-1 w-full rounded-md border border-line bg-field px-3 py-2 text-ink" /></label>
                  <label className="block"><span className="text-sm font-semibold text-slate-700">Work style</span><input readOnly value="Remote" className="mt-1 w-full rounded-md border border-line bg-field px-3 py-2 text-ink" /></label>
                  <label className="block sm:col-span-2"><span className="text-sm font-semibold text-slate-700">Keywords</span><textarea readOnly rows={3} value="TypeScript, React, Node.js, PostgreSQL, workflow automation" className="mt-1 w-full rounded-md border border-line bg-field px-3 py-2 text-ink" /></label>
                </div>
                <button disabled={loading} className="focus-ring mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
                  {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  {loading ? "Ranking jobs..." : "Search sample jobs"}
                </button>
              </form>
            </div>
          ) : null}

          {stage === "results" ? (
            <div>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 2</p><h2 className="mt-2 text-3xl font-semibold">Choose a strong match</h2></div>
                <button disabled={loading} onClick={() => advance("resume", 900)} className="focus-ring inline-flex w-fit items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
                  {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {loading ? "Tailoring resume..." : "Generate tailored resume"}
                </button>
              </div>
              <div className="mt-6 grid gap-3">
                {jobs.map((job) => (
                  <label key={job.id} className={`grid cursor-pointer gap-4 rounded-lg border p-4 shadow-sm transition sm:grid-cols-[auto_1fr_auto] sm:items-center ${selectedJob === job.id ? "border-[#68bca3] bg-[#e9f8f2]" : "border-line bg-white hover:border-[#9bcdbc]"}`}>
                    <input type="radio" name="job" checked={selectedJob === job.id} onChange={() => setSelectedJob(job.id)} className="h-4 w-4 text-brand" />
                    <div><p className="font-semibold text-ink">{job.title}</p><p className="mt-1 text-sm text-slate-600">{job.company} - {job.location}</p><p className="mt-2 text-xs font-semibold text-slate-500">{job.source} · {job.salary}</p></div>
                    <div className="flex items-center gap-2"><Radar className="h-4 w-4 text-brand" /><span className="text-2xl font-semibold text-ink">{job.score}%</span></div>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {stage === "resume" ? (
            <div className="grid gap-7 lg:grid-cols-[0.68fr_1.32fr] lg:items-start">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 3</p>
                <h2 className="mt-2 text-3xl font-semibold">Resume generated</h2>
                <div className="mt-5 rounded-lg border border-[#a8dec9] bg-[#daf8ec] p-4 text-[#174f44]">
                  <p className="text-4xl font-semibold">{selected.score}%</p><p className="mt-1 text-sm font-semibold">Estimated ATS match</p>
                </div>
                <div className="mt-4 space-y-2 text-sm text-slate-700">
                  {["Matched: TypeScript, React, Node.js, PostgreSQL", "Reordered experience for workflow automation", "Kept every claim tied to the saved profile"].map((item) => <p key={item} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{item}</p>)}
                </div>
                <button onClick={() => setStage("review")} className="focus-ring mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-black"><ShieldCheck className="h-4 w-4" />Prepare application review</button>
              </div>
              <article className="bg-[#e4ece8] p-3 shadow-[0_24px_70px_rgba(18,27,26,0.12)] sm:p-6">
                <div className="mx-auto min-h-[640px] max-w-[720px] bg-white px-7 py-8 text-[#101716] shadow-sm sm:px-12 sm:py-11">
                  <div className="border-b-2 border-[#101716] pb-4"><h3 className="text-2xl font-semibold">Jordan Rivera</h3><p className="mt-1 text-sm">Senior Full-Stack Engineer · Chicago, IL · jordan@example.com</p></div>
                  <section className="mt-6"><h4 className="text-xs font-bold uppercase tracking-[0.14em]">Professional Summary</h4><p className="mt-2 text-sm leading-6">Full-stack engineer with 6 years of experience building reliable workflow products, secure operational dashboards, and measurable process automation with TypeScript, React, Node.js, and PostgreSQL.</p></section>
                  <section className="mt-6"><h4 className="text-xs font-bold uppercase tracking-[0.14em]">Core Skills</h4><p className="mt-2 text-sm leading-6">TypeScript · React · Next.js · Node.js · PostgreSQL · Prisma · Workflow automation · Product collaboration</p></section>
                  <section className="mt-6"><div className="flex justify-between gap-4"><div><h4 className="font-semibold">Senior Full-Stack Engineer</h4><p className="text-sm">Northstar Systems</p></div><p className="text-sm">2021-Present</p></div><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6"><li>Reduced manual operations time by 42% through internal workflow tooling.</li><li>Improved high-traffic application performance by 31%.</li><li>Reduced deployment failures by 25% through release automation.</li></ul></section>
                  <section className="mt-6"><h4 className="text-xs font-bold uppercase tracking-[0.14em]">Target Role</h4><p className="mt-2 text-sm font-semibold">{selected.title} at {selected.company}</p></section>
                </div>
              </article>
            </div>
          ) : null}

          {stage === "review" ? (
            <div className="grid gap-7 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
              <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 4</p><h2 className="mt-2 text-3xl font-semibold">Application review</h2><p className="mt-3 text-sm leading-6 text-slate-600">The real workspace prepares this checkpoint before any external submission. Login, CAPTCHA, legal questions, or missing sensitive details pause the flow.</p></div>
              <section className="rounded-lg bg-[#101716] p-5 text-white shadow-[0_30px_90px_rgba(0,0,0,0.28)] sm:p-7">
                <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a7f5dc]">Ready for your decision</p><h3 className="mt-2 text-2xl font-semibold">{selected.title}</h3><p className="mt-1 text-sm text-[#cbdad5]">{selected.company} · {selected.location}</p></div><ShieldCheck className="h-7 w-7 text-[#a7f5dc]" /></div>
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {["Profile details checked", "Tailored resume attached", "ATS match reviewed", "External submission not started"].map((item) => <div key={item} className="flex items-center gap-2 rounded-md border border-white/12 bg-white/[0.06] px-3 py-3 text-sm text-[#e9f2ef]"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#70f0c7]" />{item}</div>)}
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  {workspaceEnabled ? <DemoAccessButton mode="workspace" label="Open full demo workspace" className="focus-ring inline-flex items-center gap-2 rounded-full bg-[#70f0c7] px-5 py-2.5 text-sm font-semibold text-[#0b1a16] hover:bg-[#8cf7d4]" /> : null}
                  <button onClick={() => setStage("search")} className="focus-ring rounded-full border border-white/24 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Restart demo</button>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
