import Link from "next/link";
import { ArrowRight, ClipboardCheck, FileCheck2, FileText, Lock, Radar, RefreshCw, Search, ShieldCheck, WandSparkles, XCircle } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { DemoAccessButton } from "@/components/demo-access-button";
import { ProductWindow } from "@/components/product-window";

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
    <main className="min-h-screen bg-white text-[#1d1d1f] antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />

      <nav className="sticky top-0 z-50 border-b border-black/[0.08] bg-white/72 backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight">
            <BrandMark className="h-7 w-7" />
            <span>CareerPilot</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#1d1d1f] hover:bg-black/[0.05]">
              Login
            </Link>
            {demoEnabled ? (
              <DemoAccessButton
                label="Live demo"
                className="focus-ring inline-flex items-center rounded-full bg-[#0071e3] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#0077ed]"
              />
            ) : (
              <Link href="/signup" className="inline-flex items-center rounded-full bg-[#0071e3] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#0077ed]">
                Sign up
              </Link>
            )}
          </div>
        </div>
      </nav>

      <section className="px-5 pb-20 pt-16 sm:pb-24 sm:pt-24">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-semibold text-[#0071e3] sm:text-base">CareerPilot</p>
          <h1 className="mt-3 text-balance text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            Your job hunt.
            <br />
            On autopilot.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-7 text-[#6e6e73] sm:text-2xl sm:leading-9">
            CareerPilot finds matching roles, tailors an ATS-ready resume for each one, and applies through LinkedIn Easy Apply or the employer portal — pausing for your approval at every checkpoint.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            {demoEnabled ? (
              <DemoAccessButton className="focus-ring inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-6 py-2.5 text-base font-medium text-white hover:bg-[#0077ed]" />
            ) : null}
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0071e3] px-6 py-2.5 text-base font-medium text-[#0071e3] hover:bg-[#0071e3]/[0.06]"
            >
              Create account <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mt-14 px-1 sm:mt-20">
          <ProductWindow />
        </div>
      </section>

      <section className="border-y border-black/[0.06] bg-[#f5f5f7] px-5 py-14">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-x-6 gap-y-10 text-center sm:grid-cols-4">
          {metrics.map(([value, label]) => (
            <div key={label}>
              <p className="text-3xl font-semibold tracking-tight sm:text-4xl">{value}</p>
              <p className="mx-auto mt-2 max-w-[170px] text-sm leading-5 text-[#6e6e73]">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-black px-5 py-24 text-white sm:py-32">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-balance text-center text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Search. Tailor. Apply.
            <br />
            <span className="text-[#86868b]">Approved by you.</span>
          </h2>
          <div className="mt-16 grid gap-4 sm:mt-20 lg:grid-cols-3">
            {productMoments.map((moment) => {
              const Icon = moment.icon;
              return (
                <article key={moment.label} className="rounded-3xl bg-[#161617] p-7">
                  <Icon aria-hidden="true" className="h-6 w-6 text-[#2997ff]" />
                  <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#86868b]">{moment.label}</p>
                  <h3 className="mt-2 text-xl font-semibold tracking-tight">{moment.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-[#a1a1a6]">{moment.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-[#f5f5f7] px-5 py-24 sm:py-32">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-balance text-center text-4xl font-semibold tracking-tight sm:text-5xl">
            Every step has a checkpoint.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-balance text-center text-lg leading-7 text-[#6e6e73]">
            The live demo starts with a completed sample profile, runs a fast job search, and lets you generate a real resume preview before preparing an application review.
          </p>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workflowSteps.map((step) => {
              const Icon = step.icon;
              return (
                <article key={step.title} className="rounded-3xl bg-white p-7 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#f5f5f7]">
                    <Icon aria-hidden="true" className="h-5 w-5 text-[#1d1d1f]" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#6e6e73]">{step.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-5 py-24 sm:py-32">
        <div className="mx-auto grid max-w-5xl items-start gap-12 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="text-sm font-semibold text-[#0071e3]">Compliance first</p>
            <h2 className="mt-3 text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              It assists. It does not pretend to be you.
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-7 text-[#6e6e73]">
              A confirmation is required before any batch starts, the resume engine rewrites only facts already in your profile, and nothing is marked as applied until the run reports success.
            </p>
            <div className="mt-8 flex items-center gap-4">
              {demoEnabled ? (
                <DemoAccessButton className="focus-ring inline-flex items-center rounded-full bg-[#1d1d1f] px-6 py-2.5 text-base font-medium text-white hover:bg-black" />
              ) : (
                <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] px-6 py-2.5 text-base font-medium text-white hover:bg-black">
                  Create your profile <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
          <ul className="grid gap-3">
            {guardrails.map((guardrail) => (
              <li key={guardrail} className="flex items-start gap-3 rounded-2xl border border-black/[0.07] bg-white px-5 py-4">
                <XCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#0071e3]" />
                <span className="text-sm leading-6 text-[#1d1d1f]">{guardrail}</span>
              </li>
            ))}
            <li className="flex items-start gap-3 rounded-2xl border border-black/[0.07] bg-white px-5 py-4">
              <FileText aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#0071e3]" />
              <span className="text-sm leading-6 text-[#1d1d1f]">Truthful content only: the resume engine reorders and rewrites facts already present in your profile.</span>
            </li>
          </ul>
        </div>
      </section>

      <footer className="border-t border-black/[0.08] bg-[#f5f5f7] px-5 py-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 text-xs text-[#6e6e73] sm:flex-row sm:items-center sm:justify-between">
          <p>Copyright © 2026 CareerPilot. All rights reserved.</p>
          <p className="font-medium text-[#1d1d1f]">Made by Sid/Yad.</p>
        </div>
      </footer>
    </main>
  );
}
