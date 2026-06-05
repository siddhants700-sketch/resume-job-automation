import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { Prisma, type ApplicationMethod } from "@prisma/client";
import { apiError, ok, parseJson } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { sendApplicationReceiptEmail, sendApplicationStatusEmail } from "@/lib/application-receipt-email";
import { friendlyRunnerMessage } from "@/lib/application-status";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type RunnerCallbackStatus = "submitted" | "failed" | "needs_user_info";

type RunnerCallbackBody = {
  runId?: string;
  applicationId?: string;
  jobId?: string;
  status?: RunnerCallbackStatus;
  message?: string;
  confirmationNumber?: string;
  evidence?: unknown;
  filledAnswers?: unknown;
};

type RunnerApplication = {
  id: string;
  user_id: string;
  job_listing_id: string;
  application_method: ApplicationMethod;
  notes: string | null;
  user: {
    email: string;
    full_name: string;
  };
  job_listing: {
    job_title: string;
    company_name: string;
    location?: string | null;
    source: string;
    job_url: string;
  };
};

function secureEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

async function requireRunnerOrCompanionToken(request: NextRequest) {
  const expected = process.env.AUTOPILOT_RUNNER_TOKEN;
  const actual = bearerToken(request.headers.get("authorization"));
  if (expected && actual && secureEqual(actual, expected)) {
    return { ok: true, response: null, companionUserId: null };
  }

  const companion = await readCompanionToken(actual);
  if (companion) {
    return { ok: true, response: null, companionUserId: companion.sub };
  }

  if (!expected) return { ok: false, response: apiError("AUTOPILOT_RUNNER_TOKEN is not configured.", 503), companionUserId: null };
  return { ok: false, response: apiError("Unauthorized runner callback.", 401), companionUserId: null };
}

function appendNote(existing: string | null, message: string) {
  return [existing, `[Runner ${new Date().toISOString()}] ${message}`].filter(Boolean).join("\n");
}

function jsonSnapshot(body: RunnerCallbackBody): Prisma.InputJsonObject {
  return JSON.parse(
    JSON.stringify({
      source: "careerpilot-runner",
      runId: body.runId,
      jobId: body.jobId,
      evidence: body.evidence ?? null,
      filledAnswers: body.filledAnswers ?? []
    })
  ) as Prisma.InputJsonObject;
}

function handoffFromEvidence(evidence: unknown) {
  if (!evidence || typeof evidence !== "object") return null;
  const value = evidence as { handoff?: unknown };
  if (!value.handoff || typeof value.handoff !== "object") return null;
  const handoff = value.handoff as { kind?: unknown; url?: unknown; portal?: unknown; reason?: unknown; actionLabel?: unknown };
  if (handoff.kind !== "portal_login") return null;
  return {
    kind: "portal_login",
    url: typeof handoff.url === "string" ? handoff.url : "",
    portal: typeof handoff.portal === "string" ? handoff.portal : "job portal",
    reason: typeof handoff.reason === "string" ? handoff.reason : "The portal needs a sign-in step before CareerPilot can continue.",
    actionLabel: typeof handoff.actionLabel === "string" ? handoff.actionLabel : "Yes, open sign-in"
  };
}

async function sendRunnerStatusEmail(application: RunnerApplication, status: "failed" | "needs_user_info", message: string) {
  try {
    return await sendApplicationStatusEmail({
      to: application.user.email,
      userName: application.user.full_name,
      method: application.application_method,
      status,
      message,
      job: application.job_listing
    });
  } catch (emailError) {
    return {
      status: "skipped" as const,
      reason: emailError instanceof Error ? emailError.message : "Status email failed."
    };
  }
}

async function upsertRunnerDraft(application: { user_id: string; job_listing_id: string }, body: RunnerCallbackBody) {
  const handoff = handoffFromEvidence(body.evidence);
  const missingField = handoff ? "login_handoff" : "application_review";
  const message = friendlyRunnerMessage(body.message);
  const draftData = {
    missing_fields: [missingField],
    required_questions: [
      {
        field: missingField,
        prompt: handoff
          ? "CareerPilot needs your permission to open the job portal sign-in handoff."
          : message || "CareerPilot needs your review before it can continue this application.",
        evidence: body.evidence ?? null
      }
    ] as Prisma.InputJsonValue,
    reason: handoff ? "Portal sign-in handoff needed." : message || "Application needs review.",
    status: "pending_user_input" as const
  };
  const existingDraft = await prisma.applicationDraft.findFirst({
    where: {
      user_id: application.user_id,
      job_listing_id: application.job_listing_id,
      status: "pending_user_input"
    },
    orderBy: { updated_at: "desc" }
  });

  if (existingDraft) {
    await prisma.applicationDraft.update({ where: { id: existingDraft.id }, data: draftData });
  } else {
    await prisma.applicationDraft.create({
      data: {
        user_id: application.user_id,
        job_listing_id: application.job_listing_id,
        ...draftData
      }
    });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireRunnerOrCompanionToken(request);
  if (auth.response) return auth.response;

  try {
    const body = await parseJson<RunnerCallbackBody>(request);
    if (!body.applicationId) return apiError("Missing applicationId.", 400);
    if (body.status !== "submitted" && body.status !== "failed" && body.status !== "needs_user_info") {
      return apiError("Invalid runner status.", 400);
    }

    const application = await prisma.application.findUnique({
      where: { id: body.applicationId },
      include: { user: true, job_listing: true }
    });
    if (!application) return apiError("Application not found.", 404);
    if (auth.companionUserId && application.user_id !== auth.companionUserId) {
      return apiError("Companion token cannot update another user's application.", 403);
    }

    const message = friendlyRunnerMessage(body.message || `Runner reported ${body.status}.`);
    const noteMessage = body.runId ? `${message} Run ID: ${body.runId}.` : message;
    const snapshot = jsonSnapshot(body);

    if (body.status === "submitted") {
      const submittedAt = new Date();
      const confirmationNumber = body.confirmationNumber || `CP-RUN-${submittedAt.getFullYear()}-${Date.now()}`;
      const updated = await prisma.application.update({
        where: { id: application.id },
        data: {
          application_status: "submitted",
          submitted_at: submittedAt,
          confirmation_number: confirmationNumber,
          confirmation_snapshot: snapshot,
          notes: appendNote(application.notes, noteMessage)
        }
      });
      await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "applied" } });

      let emailDelivery;
      try {
        emailDelivery = await sendApplicationReceiptEmail({
          to: application.user.email,
          userName: application.user.full_name,
          confirmationNumber,
          submittedAt,
          method: application.application_method,
          job: application.job_listing
        });
      } catch (emailError) {
        emailDelivery = {
          status: "skipped" as const,
          reason: emailError instanceof Error ? emailError.message : "Receipt email failed."
        };
      }

      await logAudit({
        userId: application.user_id,
        action: "autopilot.runner.submitted",
        entityType: "application",
        entityId: application.id,
        metadata: { runId: body.runId, confirmationNumber, evidence: body.evidence ?? null, emailDelivery }
      });

      return ok({ application: updated, emailDelivery });
    }

    if (body.status === "needs_user_info") {
      await upsertRunnerDraft(application, body);
      const emailDelivery = await sendRunnerStatusEmail(application, "needs_user_info", message);
      const updated = await prisma.application.update({
        where: { id: application.id },
        data: {
          application_status: "needs_user_info",
          confirmation_snapshot: snapshot,
          notes: appendNote(application.notes, noteMessage)
        }
      });
      await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "draft" } });
      await logAudit({
        userId: application.user_id,
        action: "autopilot.runner.needs_user_info",
        entityType: "application",
        entityId: application.id,
        metadata: { runId: body.runId, evidence: body.evidence ?? null, emailDelivery }
      });
      return ok({ application: updated, emailDelivery });
    }

    const emailDelivery = await sendRunnerStatusEmail(application, "failed", message);
    const updated = await prisma.application.update({
      where: { id: application.id },
      data: {
        application_status: "failed",
        confirmation_snapshot: snapshot,
        notes: appendNote(application.notes, noteMessage)
      }
    });
    await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "failed" } });
    await logAudit({
      userId: application.user_id,
      action: "autopilot.runner.failed",
      entityType: "application",
      entityId: application.id,
      metadata: { runId: body.runId, evidence: body.evidence ?? null, emailDelivery }
    });
    return ok({ application: updated, emailDelivery });
  } catch (error) {
    return apiError("Runner callback failed.", 400, error instanceof Error ? error.message : error);
  }
}
