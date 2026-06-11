export type OpenAIMessage = { role: "system" | "user" | "assistant"; content: string };

export function isOpenAIConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function parseOpenAIText(data: unknown) {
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

// Calls the OpenAI Responses API and returns raw model text, or null when the
// provider is not configured or the request fails. Callers must always have a
// deterministic fallback so the feature degrades gracefully without a key.
export async function callOpenAIJson(input: OpenAIMessage[], options: { temperature?: number; timeoutMs?: number } = {}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        input,
        text: { format: { type: "json_object" } },
        temperature: options.temperature ?? 0.2
      })
    });

    if (!response.ok) {
      await response.text().catch(() => "");
      console.error("openai.request_failed", { status: response.status });
      return null;
    }

    return parseOpenAIText(await response.json()) || null;
  } catch (error) {
    console.warn("openai.request_error", error instanceof Error ? error.message : error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
