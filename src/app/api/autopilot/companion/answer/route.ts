import { NextRequest } from "next/server";
import { apiError, ok, parseJson } from "@/lib/api";
import { bearerToken, readCompanionToken } from "@/lib/autopilot-companion";
import { type ApplicationQuestion, resolveApplicationAnswers } from "@/lib/autopilot-answers";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type AnswerRequest = {
  job?: { title?: unknown; company?: unknown; description?: unknown };
  questions?: unknown;
};

function asString(value: unknown, max = 600) {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function sanitizeQuestions(value: unknown): ApplicationQuestion[] {
  if (!Array.isArray(value)) return [];
  const types = new Set(["text", "textarea", "select", "radio", "number"]);
  return value
    .map((item, index): ApplicationQuestion | null => {
      if (!item || typeof item !== "object") return null;
      const record = item as Record<string, unknown>;
      const id = asString(record.id, 60) || `q${index}`;
      const label = asString(record.label, id === "__portal_action__" || id === "__portal_plan__" ? 8000 : 400);
      if (!label) return null;
      const type = typeof record.type === "string" && types.has(record.type) ? (record.type as ApplicationQuestion["type"]) : "text";
      const options = Array.isArray(record.options)
        ? record.options.map((option) => asString(option, 200)).filter(Boolean).slice(0, 40)
        : undefined;
      return {
        id,
        label,
        type,
        options
      };
    })
    .filter((question): question is ApplicationQuestion => Boolean(question))
    .slice(0, 25);
}

export async function POST(request: NextRequest) {
  const token = bearerToken(request.headers.get("authorization"));
  const payload = await readCompanionToken(token);
  if (!payload) return apiError("Unauthorized companion request.", 401);

  const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, is_active: true } });
  if (!user?.is_active) return apiError("Companion user is inactive.", 401);

  try {
    const body = await parseJson<AnswerRequest>(request);
    const questions = sanitizeQuestions(body.questions);
    if (!questions.length) return ok({ answers: {}, source: "none" });

    const result = await resolveApplicationAnswers({
      userId: user.id,
      job: {
        title: asString(body.job?.title, 200),
        company: asString(body.job?.company, 200),
        description: asString(body.job?.description, 1500)
      },
      questions
    });

    return ok(result);
  } catch (error) {
    console.error("companion_answer.failed", error instanceof Error ? error.message : error);
    return apiError("Could not resolve application answers.", 400, error instanceof Error ? error.message : error);
  }
}
