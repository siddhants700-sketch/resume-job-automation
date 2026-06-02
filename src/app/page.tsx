import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Lock, Radar, ShieldCheck, Sparkles } from "lucide-react";
import { CareerOrbitScene } from "@/components/career-orbit-scene";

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
    body: "ATS estimates, keyword coverage, and transparent skill gaps are generated from truthful profile data only.",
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
  ["90%+", "target match when truthfully possible"],
  ["0", "unapproved submissions"],
  ["2", "strict user roles"],
  ["100%", "user-scoped records"]
];

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7faf6] text-ink">
      <section className="relative min-h-screen overflow-hidden bg-[linear-gradient(180deg,#fbfdf9_0%,#eef4ef_78%,#dde6df_100%)]">
        <div className="absolute inset-0 opacity-[0.16] [background-image:linear-gradient(#0f1715_1px,transparent_1px),linear-gradient(90deg,#0f1715_1px,transparent_1px)] [background-size:48px_48px]" />
        <div className="absolute inset-y-0 right-0 w-[72%] bg-[radial-gradient(ellipse_at_70%_42%,rgba(112,240,199,0.28),transparent_34%),linear-gradient(90deg,rgba(247,250,246,0)_0%,rgba(247,250,246,0.76)_82%,rgba(247,250,246,0.92)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-52 bg-[linear-gradient(180deg,rgba(247,250,246,0)_0%,rgba(16,23,22,0.1)_48%,rgba(16,23,22,0.34)_100%)]" />
        <div className="relative h-screen overflow-hidden">
          <CareerOrbitScene />
          <div aria-hidden="true" className="pointer-events-none absolute right-8 top-[18%] z-[6] hidden h-[430px] w-[48vw] max-w-[720px] [perspective:1400px] lg:block">
            <div className="absolute inset-0 [transform-style:preserve-3d]">
              <div
                className="absolute right-[18%] top-4 h-56 w-[390px] rounded-lg border border-white/70 bg-white/82 p-5 shadow-[0_42px_120px_rgba(18,27,26,0.2)] backdrop-blur-xl"
                style={{ transform: "rotateX(8deg) rotateY(-22deg) translateZ(74px)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">ATS profile</span>
                  <Radar className="h-5 w-5 text-brand" />
                </div>
                <div className="mt-10 h-3 w-3/4 rounded-full bg-[#dce5df]" />
                <div className="mt-4 h-3 w-11/12 rounded-full bg-[#dce5df]" />
                <div className="mt-4 h-3 w-2/3 rounded-full bg-[#dce5df]" />
                <div className="mt-8 grid grid-cols-3 gap-3">
                  <div className="h-12 rounded-md bg-[#101716] shadow-inner" />
                  <div className="h-12 rounded-md bg-[#70f0c7]" />
                  <div className="h-12 rounded-md bg-[#e5a23b]" />
                </div>
              </div>
              <div
                className="absolute right-0 top-36 h-48 w-[350px] rounded-lg border border-white/58 bg-[#101716] p-5 text-white shadow-[0_38px_110px_rgba(0,0,0,0.36)]"
                style={{ transform: "rotateX(5deg) rotateY(-14deg) translateZ(118px)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">Resume draft</span>
                  <FileText className="h-5 w-5 text-[#a7f5dc]" />
                </div>
                <p className="mt-10 text-5xl font-semibold tracking-normal">92%</p>
                <p className="mt-3 text-sm leading-6 text-white/68">Matched keywords and review-ready PDF generated from verified profile facts.</p>
              </div>
              <div
                className="absolute right-[42%] top-48 h-40 w-[300px] rounded-lg border border-white/68 bg-white/74 p-5 shadow-[0_32px_90px_rgba(18,27,26,0.16)] backdrop-blur-xl"
                style={{ transform: "rotateX(10deg) rotateY(18deg) translateZ(34px)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#60706c]">Human gate</span>
                  <ShieldCheck className="h-5 w-5 text-brand" />
                </div>
                <div className="mt-9 h-2 w-full rounded-full bg-[#dce5df]" />
                <div className="mt-3 h-2 w-4/5 rounded-full bg-[#dce5df]" />
                <div className="mt-7 h-10 w-32 rounded-full bg-[#101716]" />
              </div>
            </div>
          </div>

          <nav className="absolute left-0 right-0 top-0 z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
            <Link href="/" className="text-sm font-semibold tracking-[0.16em] text-ink">
              CAREERPILOT
            </Link>
            <div className="flex items-center gap-2 rounded-full border border-white/60 bg-white/72 p-1 shadow-soft backdrop-blur-xl">
              <Link href="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-ink hover:bg-white">
                Login
              </Link>
              <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black">
                Signup
              </Link>
            </div>
          </nav>

          <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-5 pb-52 pt-28 sm:px-8 sm:pb-32 lg:px-10">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/64 px-4 py-2 text-sm font-semibold text-ink shadow-sm backdrop-blur-xl">
                <Sparkles aria-hidden="true" className="h-4 w-4 text-mint" />
                Truthful resumes. Human-approved applications.
              </p>
              <h1 className="mt-6 max-w-4xl text-6xl font-semibold leading-[0.9] tracking-normal text-ink sm:text-7xl lg:text-9xl">
                CareerPilot
              </h1>
              <p className="mt-7 max-w-2xl text-xl leading-8 text-[#3b4846] sm:text-2xl sm:leading-9">
                A private career command center that turns your profile into tailored resumes, ranked jobs, draft-safe applications, and review-ready submissions.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white shadow-soft hover:bg-black">
                  Start building <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link href="/login" className="rounded-full border border-ink/12 bg-white/70 px-6 py-3 text-sm font-semibold text-ink shadow-sm backdrop-blur-xl hover:bg-white">
                  Sign in
                </Link>
              </div>
            </div>

            <div className="absolute bottom-8 left-5 right-5 z-10 mx-auto grid max-w-7xl grid-cols-2 gap-3 sm:grid-cols-4 sm:px-3 lg:px-5">
              {metrics.map(([value, label]) => (
                <div key={label} className="min-h-[86px] rounded-lg border border-white/70 bg-white/76 px-3 py-3 shadow-[0_20px_60px_rgba(18,27,26,0.12)] backdrop-blur-xl sm:px-4">
                  <p className="text-xl font-semibold text-ink sm:text-2xl">{value}</p>
                  <p className="mt-1 text-[10px] font-semibold uppercase leading-4 tracking-[0.14em] text-[#60706c] sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="relative bg-[#101716] px-5 pb-16 text-white sm:px-8 lg:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,rgba(221,230,223,0.28)_0%,rgba(16,23,22,0)_100%)]" />
        <div className="relative z-20 mx-auto -mt-28 grid max-w-7xl gap-4 lg:grid-cols-3">
          {productMoments.map((moment) => {
            const Icon = moment.icon;
            return (
              <article key={moment.label} className="rounded-lg border border-white/16 bg-[linear-gradient(180deg,#15201e_0%,#0b1110_100%)] p-6 text-white shadow-[0_28px_90px_rgba(0,0,0,0.42)] ring-1 ring-white/5 transition-transform duration-300 hover:-translate-y-1">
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

        <div className="mx-auto grid max-w-7xl gap-12 pt-16 lg:grid-cols-[0.88fr_1.12fr] lg:items-start">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">Built for serious workflows</p>
            <h2 className="mt-5 text-4xl font-semibold leading-[0.98] tracking-normal sm:text-5xl lg:text-7xl">
              From job search to final review, every step has a checkpoint.
            </h2>
          </div>
          <div className="grid gap-3">
            {[
              ["Private profile", "Every user-specific query is scoped by user_id. Regular users never see another user record."],
              ["Resume engine", "Keyword matching, ATS score reasoning, missing gaps, and PDF export without inventing experience."],
              ["Application drafts", "Missing fields, unknown questions, login needs, and unsupported portals are saved instead of forced."],
              ["Master admin", "User management, applications, resumes, drafts, logs, and analytics stay behind master_admin access."]
            ].map(([title, body]) => (
              <div key={title} className="grid gap-4 border-t border-white/12 py-6 sm:grid-cols-[0.36fr_1fr]">
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-base leading-7 text-white/66">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f8faf7] px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand">Compliance first</p>
              <h2 className="mt-4 max-w-4xl text-4xl font-semibold leading-none tracking-normal text-ink sm:text-5xl lg:text-7xl">
                It assists. It does not pretend to be you.
              </h2>
            </div>
            <Link href="/signup" className="inline-flex w-fit items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white hover:bg-black">
              Create your profile <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { icon: CheckCircle2, title: "Approval gate", text: "A confirmation checkbox is required before submission is recorded." },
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
    </main>
  );
}
