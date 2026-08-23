import { JOB_REQUISITION_CLOSED_TEXT } from "./application-status";

type AvailabilityJob = {
  job_url: string;
  external_apply_url?: string | null;
};

export type JobAvailabilityResult =
  | { status: "available"; checkedUrl: string }
  | { status: "unavailable"; checkedUrl: string; reason: string }
  | { status: "unknown"; checkedUrl: string; reason: string };

const unavailablePatterns = [
  /\b(job|position|posting|vacancy|role)\s+(is\s+)?(no longer available|not available|no longer open|closed|expired|filled)\b/i,
  /\b(no longer accepting applications|not accepting applications|applications (are )?closed)\b/i,
  /\b(this|the)\s+(job|position|posting|vacancy|role)\s+(has\s+)?(expired|closed|been filled)\b/i,
  /\bjob requisition\s+(is\s+)?no longer available\b/i,
  /\bwe (couldn't|could not|can't|cannot) find (this|the) job\b/i
];

function checkedUrl(job: AvailabilityJob) {
  return job.external_apply_url?.trim() || job.job_url.trim();
}

function unavailableText(text: string) {
  return unavailablePatterns.some((pattern) => pattern.test(text));
}

export async function checkJobAvailability(job: AvailabilityJob): Promise<JobAvailabilityResult> {
  const url = checkedUrl(job);
  if (!url) return { status: "unknown", checkedUrl: "", reason: "No job URL is saved." };

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { status: "unknown", checkedUrl: url, reason: "Saved job URL is invalid." };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { status: "unknown", checkedUrl: url, reason: "Saved job URL is not web-checkable." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "User-Agent": "CareerPilotAvailabilityCheck/1.0 (+https://resumebuild.store)"
      }
    });

    if (response.status === 404 || response.status === 410) {
      return { status: "unavailable", checkedUrl: response.url || url, reason: JOB_REQUISITION_CLOSED_TEXT };
    }
    if ([401, 403, 429, 999].includes(response.status) || response.status >= 500) {
      return { status: "unknown", checkedUrl: response.url || url, reason: `Site returned ${response.status}; keeping the job active.` };
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
      return { status: "available", checkedUrl: response.url || url };
    }

    const text = (await response.text()).slice(0, 180000);
    if (unavailableText(text)) {
      return { status: "unavailable", checkedUrl: response.url || url, reason: JOB_REQUISITION_CLOSED_TEXT };
    }
    return { status: "available", checkedUrl: response.url || url };
  } catch (error) {
    const reason = error instanceof Error && error.name === "AbortError" ? "Availability check timed out; keeping the job active." : "Availability check failed; keeping the job active.";
    return { status: "unknown", checkedUrl: url, reason };
  } finally {
    clearTimeout(timeout);
  }
}
