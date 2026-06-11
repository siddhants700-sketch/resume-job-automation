import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, FileCheck2, FileText, Lock, Radar, RefreshCw, Search, ShieldCheck, Sparkles, WandSparkles, XCircle } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { CareerOrbitScene } from "@/components/career-orbit-scene";
import { DemoAccessButton } from "@/components/demo-access-button";
import { Hero3DScrollStack } from "@/components/hero-3d-scroll-stack";

const productMoments = [
  {
    label: "Profile",
    title: "Your career record, kept private.",
    body: "Save the facts that matter: experience, achievements, work authorization, reusable answers, and role targets.",
    icon: Lock
  },
  {
    label: "Match",
    title: "Every resume responds to the role.",
    body: "ATS target signals, keyword coverage, and transparent skill gaps are generated from truthful profile data only.",
    icon: Radar
  },
  {
    label: "Apply",
    title: "Automation pauses where it should.",
    body: "Drafts capture missing fields, unsupported portals, login needs, and final human approval before submission.",
    icon: ShieldCheck
  }
];

const metrics = [
  ["1 profile", "reused across tailored resumes"],
  ["92%", "sample ATS match in the live demo"],
  ["PDF + DOCX", "download-ready resume formats"],
  ["You", "approve before any submission"]
];

const workflowSteps = [
  { icon: Search, title: "Search jobs", text: "Choose a role, location, work style, and keywords. Results are ranked against your saved profile." },
  { icon: Radar, title: "Compare matches", text: "See the estimated ATS fit, source, requirements, and role details before selecting anything." },
  { icon: WandSparkles, title: "Tailor the resume", text: "Generate a role-specific resume and optional cover letter using only facts already in your profile." },
  { icon: ClipboardCheck, title: "Review the application", text: "Check the resume, saved answers, missing fields, and portal method before approving the next step." },
  { icon: FileCheck2, title: "Track the outcome", text: "Keep submitted, paused, and unsuccessful attempts together with the relevant job and resume." },
  { icon: RefreshCw, title: "Reuse what works", text: "Your profile and reusable answers make the next search and resume faster without losing your review step." }
];

const guardrails = [
  "No fake identity or burner account creation.",
  "No CAPTCHA, OTP, login, or security-control bypassing.",
  "No job marked as applied until the runner reports success.",
  "No unlimited mass spam; match thresholds and run caps stay enforced."
];

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "CareerPilot",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: "https://resumebuild.store",
  description: "AI resume builder and guided job application batch workspace for ATS-ready resumes, cover letters, selected jobs, and application tracking.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD"
  }
};

export default function LandingPage() {
  const demoEnabled = process.env.DEMO_MODE === "true";

  return (
    <main className="min-h-screen overflow-hidden bg-[#fffaf2] text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <section className="relative overflow-hidden bg-[linear-gradient(135deg,#fffaf2_0%,#effdf7_43%,#edf7ff_74%,#fff2e2_100%)]">
        <div className="absolute inset-0 opacity-[0.16] [background-image:linear-gradient(#0f1715_1px,transparent_1px),linear-gradient(90deg,#0f1715_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(90deg,#70f0c7_0%,#7bd3ff_38%,#e5a23b_74%,#d96a5b_100%)]" />
        <div className="absolute inset-y-0 right-0 hidden w-[58%] bg-[linear-gradient(90deg,rgba(255,250,242,0)_0%,rgba(112,240,199,0.22)_42%,rgba(123,211,255,0.2)_70%,rgba(229,162,59,0.14)_100%)] md:block" />
        <div className="relative min-h-[920px] overflow-hidden sm:min-h-[900px] lg:min-h-[calc(100vh-56px)]">
          <CareerOrbitScene />
          <Hero3DScrollStack />

          <nav className="absolute left-0 right-0 top-0 z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
            <Link href="/" className="inline-flex items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
              <BrandMark className="h-9 w-9" />
              <span>CAREERPILOT</span>
            </Link>
            <div className="flex items-center gap-2 rounded-full border border-white/60 bg-white/72 p-1 shadow-soft backdrop-blur-xl">
              <Link href="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-ink hover:bg-white">
                Login
              </Link>
              {demoEnabled ? <DemoAccessButton label="Live demo" className="focus-ring inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black" /> : null}
            </div>
          </nav>

          <div className="relative z-10 mx-auto flex min-h-[920px] max-w-7xl flex-col px-5 pb-8 pt-28 sm:min-h-[900px] sm:px-8 sm:pb-10 lg:min-h-[calc(100vh-56px)] lg:px-10">
            <div className="grid flex-1 gap-10 lg:grid-cols-[0.88fr_0.82fr] lg:items-center">
              <div className="max-w-3xl">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/72 px-4 py-2 text-sm font-semibold text-ink shadow-[0_16px_46px_rgba(18,27,26,0.12)] backdrop-blur-xl">
                  <Sparkles aria-hidden="true" className="h-4 w-4 text-mint" />
                  Resume studio with real momentum.
                </p>
                <h1 className="mt-6 max-w-4xl text-5xl font-semibold leading-[0.94] tracking-normal text-ink sm:text-7xl lg:text-8xl xl:text-9xl">
                  CareerPilot
                </h1>
                <p className="mt-7 max-w-2xl text-lg leading-8 text-[#324441] sm:text-2xl sm:leading-9">
                  A private career command center that turns your profile into tailored resumes, ranked jobs, draft-safe applications, and review-ready submissions.
                </p>
                <div className="mt-9 flex flex-wrap gap-3">
                  {demoEnabled ? <DemoAccessButton className="focus-ring inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#101716_0%,#12705d_100%)] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_48px_rgba(18,112,93,0.28)] hover:brightness-105" /> : null}
                  <Link href="/signup" className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/82 px-6 py-3 text-sm font-semibold text-ink shadow-sm backdrop-blur-xl hover:bg-white">
                    Create account <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="hidden lg:block" />
            </div>

            <div className="relative z-10 mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {metrics.map(([value, label]) => (
                <div key={label} className="min-h-[86px] rounded-lg border border-white/76 bg-white/86 px-3 py-3 shadow-[0_20px_60px_rgba(18,27,26,0.14)] backdrop-blur-xl sm:px-4">
                  <p className="text-xl font-semibold text-ink sm:text-2xl">{value}</p>
                  <p className="mt-1 text-[10px] font-semibold uppercase leading-4 tracking-[0.12em] text-[#60706c] sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="relative bg-[linear-gradient(180deg,#101716_0%,#0b1110_100%)] px-5 pb-16 pt-8 text-white sm:px-8 lg:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,rgba(112,240,199,0.14)_0%,rgba(16,23,22,0)_100%)]" />
        <div className="relative z-20 mx-auto grid max-w-7xl gap-4 lg:grid-cols-3">
          {productMoments.map((moment) => {
            const Icon = moment.icon;
            return (
              <article key={moment.label} className="rounded-lg border border-white/16 bg-[linear-gradient(180deg,#172522_0%,#0b1110_100%)] p-6 text-white shadow-[0_28px_90px_rgba(0,0,0,0.42)] ring-1 ring-white/5 transition-transform duration-300 hover:-translate-y-1">
                <div className="mb-5 h-1 w-20 rounded-full bg-[linear-gradient(90deg,#70f0c7,#e5a23b)]" />
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">{moment.label}</span>
                  <Icon aria-hidden="true" className="h-5 w-5 text-[#a7f5dc]" />
                </div>
                <h2 className="mt-8 text-2xl font-semibold tracking-normal">{moment.title}</h2>
                <p className="mt-4 text-sm leading-6 text-white/72">{moment.body}</p>
              </article>
            );
          })}
        </div>

        <div className="mx-auto grid max-w-7xl gap-12 pt-10 lg:grid-cols-[0.88fr_1.12fr] lg:items-start lg:pt-12">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">Built for serious workflows</p>
            <h2 className="mt-5 text-4xl font-semibold leading-[0.98] tracking-normal sm:text-5xl lg:text-7xl">
              From job search to batch approval, every step has a checkpoint.
            </h2>
          </div>
          <div className="grid gap-3">
            {[
              ["Search with context", "CareerPilot uses your role targets, location, skills, and preferences to rank the jobs worth reviewing first."],
              ["Understand the match", "Every result shows its source, requirements, estimated fit, and the details you should inspect before selecting it."],
              ["Generate with evidence", "The tailored resume draws only from your saved experience, skills, education, and measurable achievements."],
              ["Stay in control", "Application preparation stops for missing information, login steps, legal questions, or anything that needs your decision."]
            ].map(([title, body]) => (
              <div key={title} className="grid gap-4 border-t border-white/12 py-6 sm:grid-cols-[0.36fr_1fr]">
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-base leading-7 text-white/66">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-[linear-gradient(135deg,#f8faf7_0%,#eefcf6_45%,#f5fbff_100%)] px-5 pb-8 pt-14 sm:px-8 lg:px-10">
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(#0f1715_1px,transparent_1px),linear-gradient(90deg,#0f1715_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="relative mx-auto max-w-7xl">
          <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-end">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand">See the complete flow</p>
              <h2 className="mt-4 text-4xl font-semibold leading-none tracking-normal text-ink sm:text-5xl">
                Search, tailor, review, and track in one place.
              </h2>
            </div>
            <p className="max-w-3xl text-base leading-7 text-slate-600 lg:justify-self-end">
              The live demo starts with a completed sample profile, runs a fast job search, and lets you generate a real resume preview before preparing an application review.
            </p>
          </div>
          <div className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <article className="min-h-[196px] rounded-2xl border border-white/70 bg-white/68 p-5 shadow-[0_22px_70px_rgba(18,27,26,0.10)] backdrop-blur-2xl">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white shadow-sm">
                  <ShieldCheck aria-hidden="true" className="h-5 w-5" />
                </span>
                <h3 className="font-semibold text-ink">Guardrails</h3>
              </div>
              <ul className="mt-4 space-y-3">
                {guardrails.map((guardrail) => (
                  <li key={guardrail} className="flex items-start gap-2 text-sm leading-6 text-slate-700">
                    <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#2f7669]" />
                    <span>{guardrail}</span>
                  </li>
                ))}
              </ul>
            </article>
            {workflowSteps.map((step) => {
              const Icon = step.icon;
              return (
                <article key={step.title} className="min-h-[196px] rounded-2xl border border-white bg-white/92 p-5 text-ink shadow-[0_22px_70px_rgba(18,27,26,0.10)] backdrop-blur-2xl">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white shadow-sm">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h3 className="font-semibold text-ink">{step.title}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-700">{step.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-[#f8faf7] px-5 pb-16 pt-8 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand">Compliance first</p>
              <h2 className="mt-4 max-w-4xl text-4xl font-semibold leading-none tracking-normal text-ink sm:text-5xl lg:text-7xl">
                It assists. It does not pretend to be you.
              </h2>
            </div>
            {demoEnabled ? <DemoAccessButton className="focus-ring inline-flex w-fit items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white hover:bg-black" /> : <Link href="/signup" className="inline-flex w-fit items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white hover:bg-black">Create your profile <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>}
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { icon: CheckCircle2, title: "Approval gate", text: "A confirmation checkbox is required before a batch starts." },
              { icon: FileText, title: "Truthful content", text: "The resume engine reorders and rewrites only facts already present in the profile." },
              { icon: ShieldCheck, title: "Portal respect", text: "No CAPTCHA, login, 2FA, anti-bot, or terms bypassing is built into the workflow." }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="rounded-lg border border-line bg-white p-6 shadow-sm">
                  <Icon aria-hidden="true" className="h-6 w-6 text-brand" />
                  <h3 className="mt-8 text-xl font-semibold text-ink">{item.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{item.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      <footer className="border-t border-line bg-white px-5 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>Copyright © 2026 CareerPilot. All rights reserved.</p>
          <p className="font-semibold text-ink">Made by Sid/Yad.</p>
        </div>
      </footer>
    </main>
  );
}
