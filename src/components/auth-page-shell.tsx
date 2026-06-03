import Link from "next/link";
import { CheckCircle2, Lock, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

export function AuthPageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[linear-gradient(135deg,#fffaf2_0%,#effdf7_42%,#edf7ff_72%,#fff2e2_100%)] px-4 py-8 text-ink">
      <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(#0f1715_1px,transparent_1px),linear-gradient(90deg,#0f1715_1px,transparent_1px)] [background-size:44px_44px]" />
      <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(90deg,#70f0c7_0%,#7bd3ff_38%,#e5a23b_74%,#d96a5b_100%)]" />
      <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-8 lg:grid-cols-[1fr_440px]">
        <section className="hidden lg:block">
          <Link href="/" className="inline-flex items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
            <BrandMark className="h-11 w-11" />
            <span>CareerPilot</span>
          </Link>
          <p className="mt-10 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/78 px-4 py-2 text-sm font-semibold shadow-sm backdrop-blur-xl">
            <Sparkles aria-hidden="true" className="h-4 w-4 text-brand" />
            Private resume and job workspace
          </p>
          <h1 className="mt-6 max-w-2xl text-5xl font-semibold leading-[0.98] tracking-normal text-ink">
            Build sharper resumes and keep every application step organized.
          </h1>
          <div className="mt-8 grid max-w-2xl gap-3">
            {[
              "Upload a resume and let AI prefill the profile.",
              "Generate job-specific resumes and optional cover letters.",
              "Track drafts, confirmations, receipts, and next steps."
            ].map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-lg border border-white/70 bg-white/76 px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-xl">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>{item}</span>
              </div>
            ))}
          </div>
          <p className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600">
            <Lock aria-hidden="true" className="h-4 w-4" />
            User-scoped records, OTP signup, and password reset are built in.
          </p>
        </section>

        <section className="w-full rounded-2xl border border-white/70 bg-white/[0.84] p-6 shadow-[0_28px_90px_rgba(18,27,26,0.18)] backdrop-blur-2xl">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark className="h-10 w-10" />
            <span className="text-sm font-semibold tracking-[0.12em] text-ink">CareerPilot</span>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}
