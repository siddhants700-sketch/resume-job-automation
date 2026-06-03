const stopWords = new Set([
  "and",
  "the",
  "for",
  "with",
  "that",
  "this",
  "from",
  "are",
  "you",
  "will",
  "have",
  "has",
  "our",
  "your",
  "into",
  "their",
  "teams",
  "work",
  "role",
  "job",
  "using",
  "about",
  "across",
  "years",
  "experience"
]);

export function toList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function unique(items: string[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function normalizeToken(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9.+#-]/g, "").trim();
}

export function keywordTokens(text: string, extraTerms: string[] = []) {
  const tokens = text
    .split(/[^a-zA-Z0-9.+#-]+/)
    .map(normalizeToken)
    .filter((token) => token.length >= 3 && !stopWords.has(token));

  return unique([...extraTerms, ...tokens].map((token) => token.trim()).filter(Boolean));
}

export function titleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
