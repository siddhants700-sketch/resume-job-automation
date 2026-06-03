import { NextRequest } from "next/server";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { sendTransactionalEmail } from "@/lib/email";

const OWNER_EMAIL = "Siddhants700@gmail.com";

type FeedbackPayload = {
  name?: unknown;
  email?: unknown;
  topic?: unknown;
  body?: unknown;
  contactMe?: unknown;
};

function textValue(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const payload = await parseJson<FeedbackPayload>(request);
    const name = textValue(payload.name, 120) || auth.user.full_name;
    const email = textValue(payload.email, 180) || auth.user.email;
    const topic = textValue(payload.topic, 160);
    const body = textValue(payload.body, 4000);
    const contactMe = payload.contactMe === true;

    if (!topic || !body) return apiError("Please add a topic and message.", 400);

    await logAudit({
      userId: auth.user.id,
      action: "feedback.submitted",
      entityType: "feedback",
      entityId: auth.user.id,
      metadata: { name, email, topic, body, contactMe }
    });

    const text = [
      `Feedback from ${name} <${email}>`,
      `Contact requested: ${contactMe ? "Yes" : "No"}`,
      "",
      `Topic: ${topic}`,
      "",
      body
    ].join("\n");

    const emailResult = await sendTransactionalEmail({
      to: OWNER_EMAIL,
      subject: `CareerPilot feedback: ${topic}`,
      text,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827;">
          <h2>CareerPilot feedback</h2>
          <p><strong>From:</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
          <p><strong>Contact requested:</strong> ${contactMe ? "Yes" : "No"}</p>
          <p><strong>Topic:</strong> ${escapeHtml(topic)}</p>
          <pre style="white-space: pre-wrap; background: #f3f4f6; padding: 12px; border-radius: 8px;">${escapeHtml(body)}</pre>
        </div>
      `
    });

    return ok({
      message: emailResult.status === "sent" ? "Feedback sent to Siddhant." : "Feedback saved. Email delivery is not configured right now.",
      emailDelivery: emailResult
    });
  } catch (error) {
    return apiError("Could not send feedback", 400, error instanceof Error ? error.message : error);
  }
}
