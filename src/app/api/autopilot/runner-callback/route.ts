import { NextRequest } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma, type ApplicationMethod } from "@prisma/client";
import { apiError, ok, parseJson } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { sendApplicationReceiptEmail } from "@/lib/application-receipt-email";
import { friendlyRunnerMessage, isJobRequisitionClosedSignal, JOB_REQUISITION_CLOSED_TEXT } from "@/lib/application-status";
import { logAudit } from "@/lib/audit";
import { extractBlockedQuestions, isApplicationComplete } from "@/lib/draft-progress";
import { sendTransactionalEmail } from "@/lib/email";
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
  const actual = bearerToken(request.headers.get("authorization"));
  const expectedTokens = [process.env.AUTOPILOT_RUNNER_TOKEN, process.env.CAREERPILOT_CALLBACK_TOKEN]
    .filter((token): token is string => Boolean(token));
  if (actual && expectedTokens.some((expected) => secureEqual(actual, expected))) {
    return { ok: true, response: null, companionUserId: null };
  }

  const companion = await readCompanionToken(actual);
  if (companion) {
    return { ok: true, response: null, companionUserId: companion.sub };
  }

  if (!expectedTokens.length) return { ok: false, response: apiError("Runner callback secret is not configured.", 503), companionUserId: null };
  return { ok: false, response: apiError("CareerPilot could not save the runner result because the callback secret did not match.", 401), companionUserId: null };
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

function hasActionableUserInput(body: RunnerCallbackBody) {
  const message = String(body.message || "");
  if (/captcha|otp|one-time|verification|verify your|sign[ -]?in|log[ -]?in|security check/i.test(message)) return true;
  if (!body.evidence || typeof body.evidence !== "object") return false;
  const evidence = body.evidence as { blockers?: unknown; unresolvedQuestions?: unknown; reason?: unknown; gateKind?: unknown };
  const reason = String(evidence.reason || "");
  const gateKind = String(evidence.gateKind || "");
  if (/captcha|verification|security_gate|security|sso|identity_gate|ai_review/i.test(`${reason} ${gateKind}`)) return true;
  if (Array.isArray(evidence.blockers) && evidence.blockers.some((item) => String(item || "").trim())) return true;
  if (Array.isArray(evidence.unresolvedQuestions) && evidence.unresolvedQuestions.some((item) => String(item || "").trim())) return true;
  return Boolean(handoffFromEvidence(body.evidence));
}

function collectSignalText(value: unknown, output: string[] = [], depth = 0) {
  if (output.length >= 40 || depth > 4 || value == null) return output;
  if (typeof value === "string") {
    output.push(value);
    return output;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 20)) collectSignalText(item, output, depth + 1);
    return output;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>).slice(0, 30)) {
      collectSignalText(item, output, depth + 1);
    }
  }
  return output;
}

function callbackIndicatesRequisitionClosed(body: RunnerCallbackBody) {
  return [body.message, ...collectSignalText(body.evidence)].some((item) => isJobRequisitionClosedSignal(item));
}

async function upsertRunnerDraft(application: { user_id: string; job_listing_id: string }, body: RunnerCallbackBody) {
  const handoff = handoffFromEvidence(body.evidence);
  const missingField = handoff ? "login_handoff" : "application_review";
  const message = friendlyRunnerMessage(body.message);
  const blocked = handoff ? [] : extractBlockedQuestions(body.evidence);
  const draftData = {
    missing_fields: blocked.length ? blocked.map((question) => question.field) : [missingField],
    required_questions: (blocked.length ? blocked : [
      {
        field: missingField,
        prompt: handoff
          ? "CareerPilot needs your permission to open the job portal sign-in handoff."
          : message || "CareerPilot needs your review before it can continue this application.",
        evidence: body.evidence ?? null
      }
    ]) as Prisma.InputJsonValue,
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
    return prisma.applicationDraft.update({ where: { id: existingDraft.id }, data: draftData });
  } else {
    return prisma.applicationDraft.create({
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
    if (isApplicationComplete(application.application_status, application.job_listing.status)) return ok({ ignored: true, reason: "already_submitted" });
    if (body.runId && application.notes?.includes(`Batch stopped for run ${body.runId}.`)) {
      return ok({ ignored: true, reason: "batch_stopped" });
    }
    if (application.job_listing.status === "saved") {
      return ok({ ignored: true, reason: "job_removed_from_queue" });
    }

    const sourceClosed = body.status !== "submitted" && callbackIndicatesRequisitionClosed(body);
    const effectiveStatus: RunnerCallbackStatus = sourceClosed ? "failed" : body.status === "needs_user_info" && !hasActionableUserInput(body) ? "failed" : body.status;
    const message = sourceClosed ? JOB_REQUISITION_CLOSED_TEXT : friendlyRunnerMessage(body.message || `Runner reported ${effectiveStatus}.`);
    const noteMessage = body.runId ? `${message} Run ID: ${body.runId}.` : message;
    const snapshot = jsonSnapshot(body);

    if (effectiveStatus === "submitted") {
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

    if (effectiveStatus === "needs_user_info") {
      const draft = await upsertRunnerDraft(application, body);
      let emailDelivery: unknown = { status: "skipped" };
      const updated = await prisma.application.update({
        where: { id: application.id },
        data: {
          application_status: "needs_user_info",
          confirmation_snapshot: snapshot,
          notes: appendNote(application.notes, noteMessage)
        }
      });
      await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: "draft" } });
      try {
        const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "https://www.resumebuild.store").replace(/\/+$/, "");
        const link = `${origin}/drafts#draft-${draft.id}`;
        const fingerprint = createHash("sha256").update(JSON.stringify(draft.required_questions)).digest("hex").slice(0, 24);
        emailDelivery = await sendTransactionalEmail({
          to: application.user.email,
          subject: "A CareerPilot application needs your input",
          text: `Your application for ${application.job_listing.job_title} at ${application.job_listing.company_name} is paused. Sign in to review the question or portal step: ${link}\nOther applications can continue. For local runs, keep Chrome open and your computer awake.`,
          html: `<p>An application is paused and needs your input.</p><p><a href="${link}">Sign in to CareerPilot to review it</a></p><p>Other applications can continue. For local runs, keep Chrome open and your computer awake.</p>`,
          idempotencyKey: `draft-question/${draft.id}/${fingerprint}`
        });
      } catch {
        emailDelivery = { status: "failed", reason: "Notification delivery failed; the question remains in Drafts." };
      }
      await logAudit({
        userId: application.user_id,
        action: "autopilot.runner.needs_user_info",
        entityType: "application",
        entityId: application.id,
        metadata: { runId: body.runId, evidence: body.evidence ?? null, emailDelivery }
      });
      return ok({ application: updated, emailDelivery });
    }

    const emailDelivery = { status: "dashboard_only" as const };
    const updated = await prisma.application.update({
      where: { id: application.id },
      data: {
        application_status: "failed",
        confirmation_snapshot: snapshot,
        notes: appendNote(application.notes, noteMessage)
      }
    });
    await prisma.jobListing.update({ where: { id: application.job_listing_id }, data: { status: sourceClosed ? "unavailable" : "failed" } });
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
