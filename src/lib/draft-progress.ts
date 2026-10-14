export function mergeDraftAnswers(existing: unknown, incoming: Record<string, unknown>, missing: string[]) {
  const answers: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(existing && typeof existing === "object" && !Array.isArray(existing) ? existing : {})) {
    if (typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) answers[key] = value;
  }
  const accepted: Record<string, string | number | boolean> = {};
  for (const field of missing) {
    const value = incoming[field];
    if (typeof value === "string" && value.trim()) accepted[field] = value.trim().slice(0, 4000);
    else if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) accepted[field] = value;
  }
  Object.assign(answers, accepted);
  return { answers, accepted, remaining: missing.filter((field) => !Object.hasOwn(accepted, field)) };
}

export function extractBlockedQuestions(evidence: unknown): { field: string; prompt: string }[] {
  if (!evidence || typeof evidence !== "object") return [];
  const data = evidence as Record<string, unknown>;
  const items = Array.isArray(data.unresolvedQuestions) && data.unresolvedQuestions.length ? data.unresolvedQuestions : data.blockers;
  if (!Array.isArray(items)) return [];
  const labels = items.map((item) => typeof item === "string" ? item : item && typeof item === "object" ? String(item.label || item.prompt || "") : "")
    .map((value) => value.trim().slice(0, 400)).filter(Boolean);
  return [...new Set(labels)].slice(0, 25).map((prompt) => ({ field: prompt, prompt }));
}

export function isApplicationComplete(status: string, jobStatus: string) {
  return status === "submitted" || jobStatus === "applied";
}


export function confirmedDraftAnswer(label: string, options: string[] | undefined, answers: unknown): string | null {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return null;
  const normalized = label.replace(/\s+/g, " ").trim().toLowerCase();
  const entry = Object.entries(answers).find(([key]) => key.replace(/\s+/g, " ").trim().toLowerCase() === normalized);
  if (!entry || !["string", "number", "boolean"].includes(typeof entry[1])) return null;
  const value = String(entry[1]).trim();
  if (!value) return null;
  if (!options?.length) return value;
  const exact = options.find((option) => option.trim().toLowerCase() === value.toLowerCase());
  if (exact) return exact;
  if (/^(yes|no)$/i.test(value)) {
    const matches = options.filter((option) => option.trim().split(/\s|[-–—:]/)[0].toLowerCase() === value.toLowerCase());
    if (matches.length === 1) return matches[0];
  }
  return null;
}
