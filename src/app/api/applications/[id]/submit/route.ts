import { NextRequest } from "next/server";
import { canMutateUserResource } from "@/lib/access-control";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { submitSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";
import { sendApplicationReceiptEmail } from "@/lib/application-receipt-email";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const application = await prisma.application.findUnique({
    where: { id },
    include: { job_listing: true, generated_resume: true }
  });
  if (!application) return apiError("Application not found", 404);
  if (!canMutateUserResource(auth.user, application.user_id)) return apiError("Forbidden", 403);

  try {
    const body = submitSchema.parse(await parseJson(request));
    const pendingDraft = await prisma.applicationDraft.findFirst({
      where: {
        user_id: application.user_id,
        job_listing_id: application.job_listing_id,
        status: "pending_user_input"
      }
    });
    if (pendingDraft) return apiError("Application still has a pending draft. Complete missing information before confirming submission.", 422);
    if (!application.generated_resume_id) return apiError("A tailored resume must be generated and approved before submission.", 422);

    const submittedAt = new Date();
    const confirmationNumber = `CP-${submittedAt.getFullYear()}-${Date.now()}`;
    const updated = await prisma.application.update({
      where: { id },
      data: {
        application_status: "submitted",
        submitted_at: submittedAt,
        confirmation_number: confirmationNumber,
        notes: [
          application.notes,
          body.portal_confirmation ? `External portal confirmation: ${body.portal_confirmation}` : "",
          body.notes,
          "Recorded after explicit user permission and confirmation that the external portal submission was completed. No security controls or third-party restrictions were bypassed."
        ]
          .filter(Boolean)
          .join("\n"),
        confirmation_snapshot: {
          confirmedByUserId: auth.user.id,
          confirmedAt: new Date().toISOString(),
          method: application.application_method,
          jobUrl: application.job_listing.job_url,
          resumeId: application.generated_resume_id,
          accuracyChecked: body.accuracy_checked,
          externalSubmissionConfirmed: body.external_submission_confirmed,
          portalConfirmation: body.portal_confirmation
        }
      }
    });

    await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "applied" } });
    await logAudit({
      userId: auth.user.id,
      action: "application.submit.confirmed",
      entityType: "application",
      entityId: id,
      metadata: { confirmationNumber, method: application.application_method }
    });

    let emailDelivery;
    try {
      emailDelivery = await sendApplicationReceiptEmail({
        to: auth.user.email,
        userName: auth.user.full_name,
        confirmationNumber,
        submittedAt,
        method: application.application_method,
        job: application.job_listing
      });
    } catch (emailError) {
      console.error("application.receipt_email.failed", emailError);
      emailDelivery = {
        status: "skipped" as const,
        reason: "Submission was saved, but the confirmation email could not be sent."
      };
    }

    return ok({
      application: updated,
      emailDelivery,
      complianceNotice: "Submission was recorded only after the user permitted the submission and confirmed the external portal submission was completed."
    });
  } catch (error) {
    return apiError("Submission failed", 400, error instanceof Error ? error.message : error);
  }
}
