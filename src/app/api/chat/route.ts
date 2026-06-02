import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { getProfileBundle } from "@/lib/profile";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

function parseOpenAIText(data: unknown) {
  if (typeof data !== "object" || !data) return "";
  const record = data as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.output)) return "";

  return record.output
    .flatMap((item) => {
      if (typeof item !== "object" || !item) return [];
      const content = (item as { content?: unknown }).content;
      return Array.isArray(content) ? content : [];
    })
    .map((item) => {
      if (typeof item !== "object" || !item) return "";
      const text = (item as { text?: unknown }).text;
      return typeof text === "string" ? text : "";
    })
    .join("");
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return apiError("ChatGPT is not configured. Add OPENAI_API_KEY to enable the assistant.", 503);

  try {
    const body = (await request.json()) as { messages?: ChatMessage[] };
    const messages = (body.messages ?? [])
      .filter((message): message is ChatMessage => (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
      .slice(-10);
    if (!messages.length) return apiError("Message is required.", 400);

    const profile = await getProfileBundle(auth.user.id);
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content:
              "You are CareerPilot's embedded ChatGPT assistant. Help with resume wording, job-fit analysis, cover letters, and application steps. Use only provided profile facts when making personal claims. If information is missing, ask for it or say it is missing."
          },
          {
            role: "user",
            content: JSON.stringify({
              profile,
              conversation: messages
            })
          }
        ],
        temperature: 0.3
      })
    });

    if (!response.ok) {
      await response.text().catch(() => "");
      console.error("chat.openai.failed", { status: response.status });
      return apiError("ChatGPT request failed. Check OPENAI_API_KEY and OPENAI_MODEL.", response.status);
    }

    const message = parseOpenAIText(await response.json());
    return ok({ message: message || "I could not generate a response." });
  } catch (error) {
    return apiError("Chat failed", 400, error instanceof Error ? error.message : error);
  }
}
