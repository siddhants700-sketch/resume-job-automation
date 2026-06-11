import { NextRequest } from "next/server";
import { type ApplicationStatus } from "@prisma/client";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getProfileBundle } from "@/lib/profile";
import { applicationSupportMessage, detectApplicationMethod, findMissingApplicationFields } from "@/lib/application";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { jobId } = await params;

  const [profile, job] = await Promise.all([
    getProfileBundle(auth.user.id),
    prisma.jobListing.findFirst({
      where: { id: jobId, user_id: auth.user.id },
      include: { generated_resumes: { orderBy: { created_at: "desc" }, take: 1 } }
    })
  ]);

  if (!profile?.profile) return apiError("Complete your profile before preparing applications.", 422);
  if (!job) return apiError("Job not found", 404);
  if (job.status === "applied") return apiError(`This job has already been applied to: ${job.job_title} at ${job.company_name}.`, 409);

  const submittedApplication = await prisma.application.findFirst({
    where: {
      user_id: auth.user.id,
      job_listing_id: job.id,
      application_status: "submitted"
    },
    select: { id: true }
  });
  if (submittedApplication) return apiError(`This job has already been applied to: ${job.job_title} at ${job.company_name}.`, 409);

  const latestResume = job.generated_resumes[0];
  const method = job.application_method || detectApplicationMethod(job.source, job.job_url);
  const missingFields = [
    ...findMissingApplicationFields(profile, method),
    ...(latestResume ? [] : ["tailored_resume_approval"])
  ];
  const status: ApplicationStatus = missingFields.length ? "needs_user_info" : "ready_for_review";

  const existingApplication = await prisma.application.findFirst({
    where: {
      user_id: auth.user.id,
      job_listing_id: job.id,
      application_status: { not: "submitted" }
    },
    orderBy: { updated_at: "desc" }
  });
  const applicationData = {
    generated_resume_id: latestResume?.id,
    application_status: status,
    application_method: method,
    notes: applicationSupportMessage(method)
  };
  const application = existingApplication
    ? await prisma.application.update({
        where: { id: existingApplication.id },
        data: applicationData
      })
    : await prisma.application.create({
        data: {
          user_id: auth.user.id,
          job_listing_id: job.id,
          ...applicationData
        }
      });

  const existingDraft = await prisma.applicationDraft.findFirst({
    where: {
      user_id: auth.user.id,
      job_listing_id: job.id,
      status: "pending_user_input"
    },
    orderBy: { updated_at: "desc" }
  });

  let draft = null;
  if (missingFields.length) {
    const draftData = {
      missing_fields: missingFields,
      reason: "Missing required fields or resume approval before CareerPilot can include this job in a batch.",
      required_questions: missingFields.map((field) => ({
        field,
        prompt: `Please provide or confirm ${field.replace(/_/g, " ")}.`
      }))
    };
    draft = existingDraft
      ? await prisma.applicationDraft.update({
          where: { id: existingDraft.id },
          data: draftData
        })
      : await prisma.applicationDraft.create({
          data: {
            user_id: auth.user.id,
            job_listing_id: job.id,
            ...draftData
          }
        });
  } else if (existingDraft) {
    await prisma.applicationDraft.update({
      where: { id: existingDraft.id },
      data: { status: "completed" }
    });
  }

  await prisma.jobListing.update({
    where: { id: job.id },
    data: { status: missingFields.length ? "draft" : "ready_for_review", application_method: method }
  });
  await logAudit({
    userId: auth.user.id,
    action: "application.prepare",
    entityType: "application",
    entityId: application.id,
    metadata: { jobId: job.id, method, missingFields }
  });

  return ok({ application, draft, missingFields, supportMessage: applicationSupportMessage(method) });
}
