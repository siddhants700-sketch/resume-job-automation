const jobIdPatterns = [
  /currentJobId=(\d{6,})/i,
  /\/jobs\/view\/(?:[^/?#]*?-)?(\d{6,})(?:[/?#]|$)/i,
  /urn(?::|%3A)li(?::|%3A)jobPosting(?::|%3A)(\d{6,})/i
];

export function extractLinkedInJobId(url) {
  const value = String(url || "");
  for (const pattern of jobIdPatterns) {
    const match = value.match(pattern);
    if (match) return match[1];
  }
  return "";
}

export function isLinkedInJobUrl(url) {
  try {
    const hostname = new URL(String(url || "")).hostname.replace(/^www\./, "").toLowerCase();
    return /(^|\.)linkedin\.com$/.test(hostname) && Boolean(extractLinkedInJobId(url));
  } catch {
    return false;
  }
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function parseEmbeddedString(raw) {
  const text = decodeHtmlEntities(String(raw || "").trim());
  if (!text) return "";
  if (text.startsWith('"')) {
    try {
      const parsed = JSON.parse(text);
      return typeof parsed === "string" ? parsed : "";
    } catch {
      return text.replace(/^"|"$/g, "").replace(/\\\//g, "/");
    }
  }
  return text.replace(/\\\//g, "/");
}

function externalUrlFrom(applyUrl) {
  try {
    const parsed = new URL(applyUrl);
    const hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (!/(^|\.)linkedin\.com$/.test(hostname)) return applyUrl;
    const redirected = parsed.searchParams.get("url") || parsed.searchParams.get("destination");
    if (!redirected) return "";
    const redirectHost = new URL(redirected).hostname.replace(/^www\./, "").toLowerCase();
    return /(^|\.)linkedin\.com$/.test(redirectHost) ? "" : redirected;
  } catch {
    return "";
  }
}

export function methodFromExternalApplyUrl(applyUrl) {
  const lower = String(applyUrl || "").toLowerCase();
  if (lower.includes("workday")) return "workday";
  if (lower.includes("greenhouse")) return "greenhouse";
  if (lower.includes("lever.co")) return "lever";
  return "company_portal";
}

export function classifyLinkedInApply(html) {
  const text = String(html || "");
  if (!text.trim()) return { kind: "unknown", applyUrl: "" };

  const applyUrlMatch = text.match(/<code[^>]+id=["']applyUrl["'][^>]*>\s*(?:<!--)?([\s\S]*?)(?:-->)?\s*<\/code>/i);
  if (applyUrlMatch) {
    const applyUrl = parseEmbeddedString(applyUrlMatch[1]);
    const externalUrl = externalUrlFrom(applyUrl);
    if (externalUrl) return { kind: "external", applyUrl: externalUrl };
  }

  const directApplyMatch = text.match(/"directApply"\s*:\s*(true|false)/i);
  if (directApplyMatch) {
    return directApplyMatch[1].toLowerCase() === "true"
      ? { kind: "easy_apply", applyUrl: "" }
      : { kind: "external", applyUrl: "" };
  }

  if (/public_jobs_apply-link-offsite|apply-button__offsite-apply-icon/i.test(text)) return { kind: "external", applyUrl: "" };
  if (/public_jobs_apply-link-onsite|apply-button--default/i.test(text)) return { kind: "easy_apply", applyUrl: "" };
  if (/offsite[-_ ]?apply/i.test(text)) return { kind: "external", applyUrl: "" };
  if (/onsite[-_ ]?apply|easy[-_ ]apply/i.test(text)) return { kind: "easy_apply", applyUrl: "" };
  return { kind: "unknown", applyUrl: "" };
}
