import Link from "next/link";
import { CheckCircle2, Lock, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

export function AuthPageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f5f5f7] px-4 py-8 text-ink">
      <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-8 lg:grid-cols-[1fr_440px]">
        <section className="hidden lg:block">
          <Link href="/" className="inline-flex items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
            <BrandMark className="h-11 w-11" />
            <span>CareerPilot</span>
          </Link>
          <p className="glass-pill mt-10 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold">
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
              <div key={item} className="glass-panel flex items-start gap-3 rounded-[16px] px-4 py-3 text-sm font-semibold text-slate-700">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>{item}</span>
              </div>
            ))}
          </div>
          <p className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600">
            <Lock aria-hidden="true" className="h-4 w-4" />
            Your profile and application history stay inside your private workspace.
          </p>
        </section>

        <section className="glass-panel w-full p-6">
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
