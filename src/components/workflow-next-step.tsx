import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
    prisma.jobListing.count({ where: { user_id: userId, status: { in: ["selected", "resume_generated", "ready_for_review", "draft", "failed"] } } }),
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
      description: `${pendingDrafts} draft${pendingDrafts === 1 ? "" : "s"} need extra details before CareerPilot can include them in a batch.`,
      href: "/drafts",
      cta: "Complete draft"
    };
  } else if (reviewApplications > 0 || selectedJobs > 0) {
    step = {
      label: "Step 4",
      eyebrow: "Selected",
      title: "Approve and start the batch",
      description: `${selectedJobs || reviewApplications} selected job${(selectedJobs || reviewApplications) === 1 ? "" : "s"} can be generated, downloaded, and started from one page.`,
      href: "/jobs/selected#batch-controls",
      cta: "Open batch controls"
    };
  } else if (foundJobs > 0) {
    step = {
      label: "Step 3",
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
      label: "Step 2",
      eyebrow: "Search",
      title: "Search for jobs",
      description: "Start with a title and location. Search results should match the role and location you enter.",
      href: "/jobs/search",
      cta: "Start search"
    };
  }

  return (
    <aside className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4" aria-label="Suggested next step">
      <div className="min-w-0">
        <p className="text-xs text-slate-500">Suggested next step</p>
        <p className="mt-1 text-sm font-medium text-ink">{step.title}</p>
      </div>
      <Link href={step.href} className="focus-ring inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:underline">
        {step.cta}<ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Link>
    </aside>
  );
}
