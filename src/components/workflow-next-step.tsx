import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/prisma";

type NextStep = {
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  cta: string;
};

function hasText(value?: string | null) {
  return Boolean(value?.trim());
}

export async function WorkflowNextStep({ userId }: { userId: string }) {
  const [user, pendingDrafts, reviewApplications, selectedJobs, foundJobs, submittedApplications] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        profile: true,
        _count: {
          select: {
            skills: true,
            work_experience: true,
            education: true
          }
        }
      }
    }),
    prisma.applicationDraft.count({ where: { user_id: userId, status: "pending_user_input" } }),
    prisma.application.count({ where: { user_id: userId, application_status: "ready_for_review" } }),
    prisma.jobListing.count({ where: { user_id: userId, status: { in: ["selected", "resume_generated", "ready_for_review", "draft"] } } }),
    prisma.jobListing.count({ where: { user_id: userId, status: "found" } }),
    prisma.application.count({ where: { user_id: userId, application_status: "submitted" } })
  ]);

  const profileReady = Boolean(
    user?.profile &&
      hasText(user.profile.phone) &&
      hasText(user.profile.location) &&
      (hasText(user.profile.current_title) || hasText(user.profile.profession)) &&
      user.profile.years_of_experience !== null &&
      user.profile.years_of_experience !== undefined &&
      (hasText(user.profile.summary) || user.profile.top_achievements.length > 0) &&
      user._count.skills >= 5 &&
      user._count.work_experience >= 1 &&
      user._count.education >= 1
  );

  let step: NextStep;
  if (!profileReady) {
    step = {
      label: "Step 1",
      eyebrow: "Profile",
      title: "Complete your profile",
      description: "Upload or fill the resume facts CareerPilot needs before it can generate a strong full-page resume.",
      href: "/profile",
      cta: "Continue profile"
    };
  } else if (pendingDrafts > 0) {
    step = {
      label: "Next",
      eyebrow: "Drafts",
      title: "Answer missing application fields",
      description: `${pendingDrafts} draft${pendingDrafts === 1 ? "" : "s"} need extra details before final review.`,
      href: "/drafts",
      cta: "Complete draft"
    };
  } else if (reviewApplications > 0) {
    step = {
      label: "Next",
      eyebrow: "Review",
      title: "Review and confirm submission",
      description: `${reviewApplications} application${reviewApplications === 1 ? "" : "s"} are ready for your final confirmation and receipt email.`,
      href: "/applications/review",
      cta: "Open final review"
    };
  } else if (selectedJobs > 0) {
    step = {
      label: "Next",
      eyebrow: "Autopilot",
      title: "Prepare an overnight run",
      description: "Selected jobs are ready to classify for Autopilot, resumes, and exception handling.",
      href: "/autopilot",
      cta: "Open Autopilot"
    };
  } else if (foundJobs > 0) {
    step = {
      label: "Next",
      eyebrow: "Selected",
      title: "Choose jobs to work on",
      description: "Pick the roles that fit, then CareerPilot will tailor the resume for each one.",
      href: "/jobs/results",
      cta: "Review matches"
    };
  } else if (submittedApplications > 0) {
    step = {
      label: "Done",
      eyebrow: "Applied",
      title: "Track your submitted jobs",
      description: "Your receipts and confirmation numbers live in Applied Jobs.",
      href: "/applications/applied",
      cta: "View receipts"
    };
  } else {
    step = {
      label: "Next",
      eyebrow: "Search",
      title: "Search for jobs",
      description: "Start with a title and location. Search results should match the role and location you enter.",
      href: "/jobs/search",
      cta: "Start search"
    };
  }

  return (
    <>
      <section className="mb-6 overflow-hidden rounded-lg border border-emerald-900/10 bg-gradient-to-r from-[#13231f] via-[#1e5148] to-[#e98049] p-[1px] shadow-sm">
        <div className="flex flex-col gap-4 rounded-[7px] bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#13231f] text-white">
              <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2f7669]">{step.label} - {step.eyebrow}</p>
              <h2 className="mt-1 text-base font-semibold text-ink">{step.title}</h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{step.description}</p>
            </div>
          </div>
          <Link href={step.href} className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black">
            {step.cta}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-30 sm:left-1/2 sm:right-auto sm:w-[360px] sm:-translate-x-1/2 lg:hidden">
        <Link
          href={step.href}
          className="focus-ring pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-white/65 bg-white/88 px-4 py-3 text-sm font-semibold text-ink shadow-2xl shadow-emerald-950/15 backdrop-blur-2xl hover:bg-white"
        >
          <span className="min-w-0">
            <span className="block text-[11px] uppercase tracking-[0.16em] text-[#2f7669]">{step.label} - {step.eyebrow}</span>
            <span className="block truncate">{step.cta}</span>
          </span>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#13231f] text-white">
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </span>
        </Link>
      </div>
    </>
  );
}
