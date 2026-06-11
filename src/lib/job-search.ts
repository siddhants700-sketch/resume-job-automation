import { type AtsProfile, scoreAtsMatch } from "@/lib/ats";
import { keywordTokens, unique } from "@/lib/text";

export type JobSearchInput = {
  target_job_title: string;
  job_description?: string | null;
  location?: string | null;
  remote_type?: string | null;
  experience_level?: string | null;
  salary_range?: string | null;
  industry?: string | null;
  keywords: string[];
  excluded_keywords: string[];
  requested_count: number;
  demo?: boolean;
};

export type SearchJobResult = {
  source: string;
  company_name: string;
  job_title: string;
  location?: string | null;
  job_url: string;
  description: string;
  requirements: string[];
  preferred_qualifications: string[];
  salary_range?: string | null;
  employment_type?: string | null;
  remote_type?: string | null;
  date_posted?: Date | null;
  estimated_match_score: number;
  application_method: "easy_apply" | "workday" | "greenhouse" | "lever" | "company_portal" | "manual";
};

type SearchJobCandidate = Omit<SearchJobResult, "estimated_match_score">;

type UnknownRecord = Record<string, unknown>;

const requestTimeoutMs = 12000;
const minimumDiscoveryCount = 20;
const weakLocationTerms = new Set(["united", "states", "usa", "remote", "worldwide", "global"]);
const genericEmployerNames = new Set([
  "linkedin",
  "linkedin jobs api",
  "google",
  "google jobs",
  "company site",
  "jobs",
  "careers",
  "workday",
  "greenhouse",
  "lever"
]);
const canonicalLocationByKey: Record<string, string> = {
  sg: "Singapore",
  singapore: "Singapore",
  singaporesingapore: "Singapore",
  singaporecity: "Singapore",
  newyork: "New York, NY",
  newyorkny: "New York, NY",
  newyorkcity: "New York, NY",
  nyc: "New York, NY",
  sanfrancisco: "San Francisco, CA",
  sanfranciscoca: "San Francisco, CA",
  sanfran: "San Francisco, CA",
  sf: "San Francisco, CA",
  bayarea: "San Francisco, CA",
  washingtondc: "Washington, DC",
  londonuk: "London, UK",
  dublinireland: "Dublin, Ireland",
  torontocanada: "Toronto, Canada",
  remoteus: "Remote, US"
};
const linkedinGeoIdByLocationKey: Record<string, string> = {
  singapore: "103804675"
};

function directCrawlersEnabled() {
  return process.env.JOB_DIRECT_CRAWLERS_ENABLED !== "false";
}

function methodFromUrl(url: string): SearchJobResult["application_method"] {
  const lower = url.toLowerCase();
  // A LinkedIn listing can use either Easy Apply or an employer portal. Treat it
  // conservatively until the LinkedIn job detail endpoint confirms the method.
  if (lower.includes("linkedin")) return "company_portal";
  if (lower.includes("workday")) return "workday";
  if (lower.includes("greenhouse")) return "greenhouse";
  if (lower.includes("lever")) return "lever";
  if (lower.includes("careers") || lower.includes("jobs")) return "company_portal";
  return "manual";
}

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function firstString(record: UnknownRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function stringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item : isRecord(item) ? firstString(item, ["name", "text", "label", "value"]) : ""))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/\r?\n|;|,/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  return [];
}

function compact(values: Array<string | null | undefined>) {
  return values.map((value) => value?.trim()).filter((value): value is string => Boolean(value));
}

function locationKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeRequestedLocation(location?: string | null) {
  const trimmed = location?.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return canonicalLocationByKey[locationKey(trimmed)] ?? trimmed;
}

function normalizeSearchInput(input: JobSearchInput): JobSearchInput {
  return {
    ...input,
    location: normalizeRequestedLocation(input.location)
  };
}

function linkedinGeoId(location?: string | null) {
  const normalized = normalizeRequestedLocation(location);
  if (!normalized) return "";
  return linkedinGeoIdByLocationKey[locationKey(normalized)] ?? "";
}

function linkedinSearchLocation(location?: string | null) {
  const normalized = normalizeRequestedLocation(location);
  if (!normalized) return "";
  return locationKey(normalized) === "singapore" ? "Singapore, Singapore" : normalized;
}

function normalizeDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function hostSource(url: string) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    if (hostname.includes("linkedin")) return "LinkedIn";
    if (hostname.includes("greenhouse")) return "Greenhouse";
    if (hostname.includes("lever")) return "Lever";
    if (hostname.includes("workday")) return "Workday";
    return hostname;
  } catch {
    return "Company site";
  }
}

function buildQuery(input: JobSearchInput, siteFilter?: string) {
  return compact([
    siteFilter,
    `"${input.target_job_title}"`,
    input.location || undefined,
    input.remote_type || undefined,
    input.experience_level || undefined,
    input.industry || undefined,
    input.keywords.slice(0, 5).join(" "),
    input.job_description ? keywordTokens(input.job_description).slice(0, 5).join(" ") : undefined
  ]).join(" ");
}

function jobSearchText(job: SearchJobCandidate) {
  return [
    job.job_title,
    job.company_name,
    job.location,
    job.description,
    ...job.requirements,
    ...job.preferred_qualifications,
    job.remote_type,
    job.employment_type
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function titleCoverage(job: SearchJobCandidate, input: JobSearchInput) {
  const roleTokens = keywordTokens(input.target_job_title);
  if (!roleTokens.length) return 1;
  const titleText = job.job_title.toLowerCase();
  const matches = roleTokens.filter((token) => titleText.includes(token)).length;
  return matches / roleTokens.length;
}

function requestedRemote(input: JobSearchInput) {
  return /\b(remote|flexible|hybrid)\b/i.test(input.remote_type ?? "");
}

function isRemoteJob(job: SearchJobCandidate) {
  return /\b(remote|anywhere|worldwide|work from home)\b/i.test(`${job.location ?? ""} ${job.remote_type ?? ""}`);
}

function locationMatches(job: SearchJobCandidate, input: JobSearchInput) {
  const requestedLocation = input.location?.trim();
  if (!requestedLocation) return true;
  if (requestedRemote(input) && isRemoteJob(job)) return true;

  const jobLocation = (job.location ?? "").toLowerCase();
  if (!jobLocation) return false;
  if (jobLocation.includes(requestedLocation.toLowerCase())) return true;

  const requestedTerms = keywordTokens(requestedLocation).filter((term) => !weakLocationTerms.has(term));
  if (!requestedTerms.length) return true;
  return requestedTerms.some((term) => jobLocation.includes(term));
}

function relevanceScore(job: SearchJobCandidate, input: JobSearchInput) {
  const text = jobSearchText(job);
  const roleTokens = keywordTokens(input.target_job_title);
  const searchTerms = unique([
    ...roleTokens,
    ...input.keywords.flatMap((keyword) => keywordTokens(keyword)),
    ...(input.job_description ? keywordTokens(input.job_description).slice(0, 20) : [])
  ]).slice(0, 36);
  const titleMatches = roleTokens.filter((token) => job.job_title.toLowerCase().includes(token)).length;
  const bodyMatches = searchTerms.filter((token) => text.includes(token)).length;
  const requiredMatches = input.keywords.filter((keyword) => text.includes(keyword.toLowerCase())).length;
  const exactTitle = job.job_title.toLowerCase().includes(input.target_job_title.toLowerCase());
  const locationOk = locationMatches(job, input);

  return (
    titleMatches * 12 +
    bodyMatches * 2 +
    requiredMatches * 5 +
    (exactTitle ? 20 : 0) +
    (locationOk ? 14 : -35)
  );
}

function filterAndRankJobs(jobs: SearchJobCandidate[], input: JobSearchInput) {
  return jobs
    .map((job) => ({
      job,
      score: relevanceScore(job, input),
      coverage: titleCoverage(job, input),
      locationOk: locationMatches(job, input)
    }))
    .filter(({ score, coverage, locationOk }) => locationOk && score >= 18 && (coverage >= 0.34 || score >= 32))
    .sort((a, b) => b.score - a.score)
    .map(({ job }) => job);
}

function supplementaryRankedJobs(jobs: SearchJobCandidate[], input: JobSearchInput, excluded: SearchJobCandidate[]) {
  const excludedUrlKeys = new Set(excluded.map(normalizedJobUrlKey).filter(Boolean));
  const excludedListingKeys = new Set(excluded.map(jobListingKey));
  return jobs
    .map((job) => ({
      job,
      urlKey: normalizedJobUrlKey(job),
      listingKey: jobListingKey(job),
      score: relevanceScore(job, input),
      coverage: titleCoverage(job, input),
      locationOk: locationMatches(job, input)
    }))
    .filter(({ urlKey, listingKey, score, coverage, locationOk }) => {
      const alreadyIncluded = (urlKey && excludedUrlKeys.has(urlKey)) || excludedListingKeys.has(listingKey);
      return !alreadyIncluded && locationOk && score >= 8 && coverage >= 0.18;
    })
    .sort((a, b) => b.score - a.score)
    .map(({ job }) => job);
}

function discoveryTargetCount(input: JobSearchInput) {
  return Math.min(100, Math.max(input.requested_count, minimumDiscoveryCount));
}

function withSearchInput(input: JobSearchInput, overrides: Partial<JobSearchInput>): JobSearchInput {
  return { ...input, ...overrides, requested_count: discoveryTargetCount(input) };
}

function roleVariants(title: string, keywords: string[]) {
  const normalized = title.replace(/\s+/g, " ").trim();
  const withoutLevel = normalized.replace(/\b(senior|sr\.?|lead|staff|principal|manager|director|head of)\b/gi, "").replace(/\s+/g, " ").trim();
  const variants = [
    normalized,
    withoutLevel,
    normalized.replace(/\bsoftware engineer\b/i, "full stack engineer"),
    normalized.replace(/\bsoftware engineer\b/i, "frontend engineer"),
    normalized.replace(/\bsoftware engineer\b/i, "backend engineer"),
    normalized.replace(/\btechnology risk\b/i, "IT audit"),
    normalized.replace(/\bIT audit\b/i, "technology risk"),
    normalized.replace(/\binformation security\b/i, "cybersecurity"),
    keywords.slice(0, 3).join(" ")
  ];

  return unique(variants.map((variant) => variant.trim()).filter((variant) => variant.length >= 3)).slice(0, 6);
}

function locationVariants(location?: string | null, remoteType?: string | null) {
  const value = normalizeRequestedLocation(location);
  const pieces = value?.split(",").map((part) => part.trim()).filter(Boolean) ?? [];
  const variants = [
    value,
    pieces.length > 1 ? pieces[pieces.length - 1] : undefined,
    remoteType?.toLowerCase().includes("remote") ? "Remote" : undefined,
    /\b(us|usa|united states|america)\b/i.test(value ?? "") ? "United States" : undefined,
    undefined
  ];

  return unique(variants.map((variant) => variant?.trim() ?? "").filter(Boolean)).slice(0, 4);
}

function expandedSearchInputs(input: JobSearchInput) {
  const roles = roleVariants(input.target_job_title, input.keywords);
  const locations = locationVariants(input.location, input.remote_type);
  const variants: JobSearchInput[] = [];

  for (const role of roles) {
    for (const location of locations.length ? locations : [""]) {
      variants.push(withSearchInput(input, { target_job_title: role, location }));
      if (variants.length >= 10) return variants;
    }
  }

  return variants;
}

async function fetchJson(url: URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      throw new Error(`${response.status} ${response.statusText} ${details}`.trim());
    }
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchText(url: URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`.trim());
    return response.text();
  } finally {
    clearTimeout(timeout);
  }
}

function linkedinJobId(url: string) {
  try {
    const parsed = new URL(url);
    const pathMatch = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)(?:\/|$)/i);
    return pathMatch?.[1] ?? parsed.searchParams.get("currentJobId") ?? "";
  } catch {
    return "";
  }
}

export async function linkedInApplicationMethod(url: string): Promise<SearchJobResult["application_method"]> {
  const jobId = linkedinJobId(url);
  if (!jobId) return "company_portal";

  try {
    const detailUrl = new URL(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${jobId}`);
    const html = await fetchText(detailUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.linkedin.com/jobs"
      }
    });
    if (/public_jobs_apply-link-offsite|apply-button__offsite-apply-icon/i.test(html)) return "company_portal";
    if (/public_jobs_apply-link-onsite|apply-button--default/i.test(html)) return "easy_apply";
  } catch (error) {
    console.warn("job_search.linkedin_apply_method_failed", { jobId, error });
  }

  return "company_portal";
}

async function classifyApplicationMethods(jobs: SearchJobCandidate[]) {
  const classified: SearchJobCandidate[] = [];
  const concurrency = 6;

  for (let start = 0; start < jobs.length; start += concurrency) {
    const batch = jobs.slice(start, start + concurrency);
    classified.push(
      ...(await Promise.all(
        batch.map(async (job) => {
          if (!/linkedin\.com/i.test(job.job_url)) return job;
          return { ...job, application_method: await linkedInApplicationMethod(job.job_url) };
        })
      ))
    );
  }

  return classified;
}

function parseTitleAndCompany(rawTitle: string, fallbackTitle: string, fallbackCompany: string) {
  const title = rawTitle
    .replace(/\s+\|\s+LinkedIn.*$/i, "")
    .replace(/\s+\|\s+Glassdoor.*$/i, "")
    .trim();
  const hiringMatch = title.match(/^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+.+)?$/i);
  if (hiringMatch) return { company_name: hiringMatch[1].trim(), job_title: hiringMatch[2].trim() };

  const atMatch = title.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (atMatch) return { job_title: atMatch[1].trim(), company_name: atMatch[2].trim() };

  const parts = title.split(/\s[-|–—]\s/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const firstLooksLikeRole = /engineer|developer|manager|analyst|designer|director|lead|architect|consultant|specialist|scientist/i.test(parts[0]);
    return firstLooksLikeRole
      ? { job_title: parts[0], company_name: parts[1] }
      : { job_title: parts[1], company_name: parts[0] };
  }

  return { job_title: title || fallbackTitle, company_name: fallbackCompany };
}

function fromWebResult(item: UnknownRecord, input: JobSearchInput, provider: string): SearchJobCandidate | null {
  const jobUrl = firstString(item, ["link", "url"]);
  if (!jobUrl) return null;

  const snippet = firstString(item, ["snippet", "description", "summary"]);
  const parsed = parseTitleAndCompany(firstString(item, ["title", "name"]), input.target_job_title, hostSource(jobUrl));

  return {
    source: `${hostSource(jobUrl)} via ${provider}`,
    company_name: parsed.company_name,
    job_title: parsed.job_title,
    location: input.location || null,
    job_url: jobUrl,
    description: snippet || `${parsed.job_title} role discovered through ${provider}. Review the posting before selecting it.`,
    requirements: input.keywords.slice(0, 8),
    preferred_qualifications: input.industry ? [input.industry] : [],
    salary_range: input.salary_range || null,
    employment_type: null,
    remote_type: input.remote_type || null,
    date_posted: null,
    application_method: methodFromUrl(jobUrl)
  };
}

function fromProviderItem(item: UnknownRecord, input: JobSearchInput, provider: string, fallbackUrl?: string): SearchJobCandidate | null {
  const jobTitle = firstString(item, ["job_title", "title", "name", "position", "role"]) || input.target_job_title;
  const companyName = firstString(item, ["company_name", "company", "companyName", "employer_name", "employer"]) || provider;
  const jobUrl = firstString(item, ["job_url", "url", "apply_url", "applyUrl", "link", "share_link"]) || fallbackUrl;
  if (!jobUrl) return null;

  return {
    source: provider,
    company_name: companyName,
    job_title: jobTitle,
    location: firstString(item, ["location", "job_location", "formattedLocation", "city"]) || input.location || null,
    job_url: jobUrl,
    description: firstString(item, ["description", "snippet", "summary", "job_description"]) || `${jobTitle} role from ${provider}. Review the source posting before selecting it.`,
    requirements: stringList(item.requirements).length ? stringList(item.requirements) : input.keywords.slice(0, 8),
    preferred_qualifications: stringList(item.preferred_qualifications ?? item.preferredQualifications ?? item.qualifications),
    salary_range: firstString(item, ["salary_range", "salary", "salaryRange", "compensation"]) || input.salary_range || null,
    employment_type: firstString(item, ["employment_type", "employmentType", "type"]) || null,
    remote_type: firstString(item, ["remote_type", "remoteType", "remote"]) || input.remote_type || null,
    date_posted: normalizeDate(item.date_posted ?? item.datePosted ?? item.posted_at ?? item.postedAt),
    application_method: methodFromUrl(jobUrl)
  };
}

function extractItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (!isRecord(data)) return [];
  for (const key of ["jobs", "results", "items", "data"]) {
    const value = data[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

function htmlToText(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchRemoteOkJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const url = new URL("https://remoteok.com/api");
  const data = await fetchJson(url, { headers: { Accept: "application/json" } });
  return extractItems(data)
    .filter(isRecord)
    .map((item) =>
      fromProviderItem(
        {
          title: firstString(item, ["position"]),
          company_name: firstString(item, ["company"]),
          location: firstString(item, ["location"]),
          job_url: firstString(item, ["url"]),
          description: htmlToText(firstString(item, ["description"])),
          requirements: stringList(item.tags),
          salary_range: firstString(item, ["salary"]),
          date_posted: firstString(item, ["date"])
        },
        input,
        "RemoteOK no-key crawler"
      )
    )
    .filter((job): job is SearchJobCandidate => Boolean(job))
    .filter((job) => `${job.job_title} ${job.description}`.toLowerCase().includes(input.target_job_title.toLowerCase().split(/\s+/)[0] ?? ""));
}

async function fetchRemotiveJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const url = new URL("https://remotive.com/api/remote-jobs");
  url.searchParams.set("search", input.target_job_title);
  const data = await fetchJson(url);
  return extractItems(isRecord(data) ? data.jobs : data)
    .filter(isRecord)
    .map((item) =>
      fromProviderItem(
        {
          title: firstString(item, ["title"]),
          company_name: firstString(item, ["company_name"]),
          location: firstString(item, ["candidate_required_location"]),
          job_url: firstString(item, ["url"]),
          description: htmlToText(firstString(item, ["description"])),
          requirements: stringList(item.tags),
          salary_range: firstString(item, ["salary"]),
          date_posted: firstString(item, ["publication_date"]),
          remote_type: "remote"
        },
        input,
        "Remotive no-key crawler"
      )
    )
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchArbeitnowJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const url = new URL("https://www.arbeitnow.com/api/job-board-api");
  const data = await fetchJson(url);
  const target = input.target_job_title.toLowerCase();
  return extractItems(isRecord(data) ? data.data : data)
    .filter(isRecord)
    .map((item) =>
      fromProviderItem(
        {
          title: firstString(item, ["title"]),
          company_name: firstString(item, ["company_name"]),
          location: firstString(item, ["location"]),
          job_url: firstString(item, ["url"]),
          description: htmlToText(firstString(item, ["description"])),
          requirements: stringList(item.tags),
          date_posted: firstString(item, ["created_at"]),
          remote_type: item.remote ? "remote" : undefined
        },
        input,
        "Arbeitnow no-key crawler"
      )
    )
    .filter((job): job is SearchJobCandidate => Boolean(job))
    .filter((job) => `${job.job_title} ${job.description}`.toLowerCase().includes(target.split(/\s+/)[0] ?? ""));
}

async function fetchJobicyJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const url = new URL("https://jobicy.com/api/v2/remote-jobs");
  url.searchParams.set("count", String(Math.min(discoveryTargetCount(input), 50)));
  const data = await fetchJson(url);
  return extractItems(isRecord(data) ? data.jobs : data)
    .filter(isRecord)
    .map((item) =>
      fromProviderItem(
        {
          title: firstString(item, ["jobTitle", "title"]),
          company_name: firstString(item, ["companyName", "company"]),
          location: firstString(item, ["jobGeo", "location"]),
          job_url: firstString(item, ["url", "jobUrl"]),
          description: htmlToText(firstString(item, ["jobDescription", "description"])),
          requirements: stringList(item.jobIndustry ?? item.tags),
          salary_range: [firstString(item, ["annualSalaryMin"]), firstString(item, ["annualSalaryMax"])].filter(Boolean).join("-"),
          date_posted: firstString(item, ["pubDate"]),
          remote_type: "remote"
        },
        input,
        "Jobicy no-key crawler"
      )
    )
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchMuseJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const url = new URL("https://www.themuse.com/api/public/jobs");
  url.searchParams.set("page", "1");
  if (input.location) url.searchParams.set("location", input.location);
  const data = await fetchJson(url);
  return extractItems(isRecord(data) ? data.results : data)
    .filter(isRecord)
    .map((item) => {
      const company = isRecord(item.company) ? firstString(item.company, ["name"]) : "";
      const locations = extractItems(item.locations)
        .filter(isRecord)
        .map((location) => firstString(location, ["name"]))
        .filter(Boolean)
        .join(", ");
      return fromProviderItem(
        {
          title: firstString(item, ["name"]),
          company_name: company,
          location: locations,
          job_url: isRecord(item.refs) ? firstString(item.refs, ["landing_page"]) : "",
          description: htmlToText(firstString(item, ["contents"])),
          requirements: input.keywords,
          date_posted: firstString(item, ["publication_date"])
        },
        input,
        "The Muse no-key crawler"
      );
    })
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchDirectHtmlCrawlerJobs(input: JobSearchInput, source: "LinkedIn"): Promise<SearchJobCandidate[]> {
  if (!directCrawlersEnabled()) return [];

  const url = new URL("https://www.linkedin.com/jobs/search");
  url.searchParams.set("keywords", input.target_job_title);
  if (input.location) url.searchParams.set("location", input.location);

  const html = await fetch(url, { headers: { Accept: "text/html" } }).then(async (response) => {
    if (!response.ok) throw new Error(`${source} direct crawler failed: ${response.status}`);
    return response.text();
  });
  const anchors = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  return anchors
    .map((match): SearchJobCandidate | null => {
      const href = match[1];
      const text = htmlToText(match[2]);
      if (!href || !text || !/job|view|jobs/i.test(href)) return null;
      const jobUrl = href.startsWith("http") ? href : new URL(href, url.origin).toString();
      const parsed = parseTitleAndCompany(text, input.target_job_title, source);
      return {
        source: `${source} direct public crawler`,
        company_name: parsed.company_name,
        job_title: parsed.job_title,
        location: input.location || null,
        job_url: jobUrl,
        description: `${parsed.job_title} posting found on ${source}. Review the public source page before selecting.`,
        requirements: input.keywords.slice(0, 8),
        preferred_qualifications: [],
        salary_range: input.salary_range || null,
        employment_type: null,
        remote_type: input.remote_type || null,
        date_posted: null,
        application_method: methodFromUrl(jobUrl)
      };
    })
    .filter((job): job is SearchJobCandidate => Boolean(job))
    .slice(0, Math.min(input.requested_count, 10));
}

async function fetchGoogleDirectCrawlerJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  if (!directCrawlersEnabled()) return [];

  const url = new URL("https://www.google.com/search");
  url.searchParams.set("q", buildQuery(input, "site:linkedin.com/jobs OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:myworkdayjobs.com"));
  const html = await fetch(url, { headers: { Accept: "text/html" } }).then(async (response) => {
    if (!response.ok) throw new Error(`Google direct crawler failed: ${response.status}`);
    return response.text();
  });
  const links = [...html.matchAll(/href="(?:\/url\?q=)?(https?:\/\/[^"&]+)[^"]*"/gi)]
    .map((match) => {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    })
    .filter((href) => /linkedin\.com\/jobs|boards\.greenhouse\.io|jobs\.lever\.co|myworkdayjobs\.com/i.test(href));

  return unique(links)
    .slice(0, Math.min(input.requested_count, 10))
    .map((jobUrl): SearchJobCandidate => {
      const parsed = parseTitleAndCompany(hostSource(jobUrl), input.target_job_title, hostSource(jobUrl));
      return {
        source: "Google direct public crawler",
        company_name: parsed.company_name,
        job_title: parsed.job_title,
        location: input.location || null,
        job_url: jobUrl,
        description: `${parsed.job_title} posting found through Google public results. Review the source page before selecting.`,
        requirements: input.keywords.slice(0, 8),
        preferred_qualifications: [],
        salary_range: input.salary_range || null,
        employment_type: null,
        remote_type: input.remote_type || null,
        date_posted: null,
        application_method: methodFromUrl(jobUrl)
      };
    });
}

function linkedinCode(value: string | null | undefined, map: Record<string, string>) {
  if (!value) return "";
  return map[value.toLowerCase()] ?? "";
}

async function fetchLinkedInGuestJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  if (!directCrawlersEnabled()) return [];

  const target = discoveryTargetCount(input);
  const baseUrl = new URL("https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search");
  baseUrl.searchParams.set("keywords", input.target_job_title);
  const linkedInLocation = linkedinSearchLocation(input.location);
  if (linkedInLocation) baseUrl.searchParams.set("location", linkedInLocation);
  const geoId = linkedinGeoId(input.location);
  if (geoId) baseUrl.searchParams.set("geoId", geoId);
  const remoteCode = linkedinCode(input.remote_type, { remote: "2", hybrid: "3", onsite: "1", "on site": "1", "on-site": "1" });
  const experienceCode = linkedinCode(input.experience_level, { internship: "1", "entry level": "2", associate: "3", senior: "4", director: "5", executive: "6" });
  if (remoteCode) baseUrl.searchParams.set("f_WT", remoteCode);
  if (experienceCode) baseUrl.searchParams.set("f_E", experienceCode);
  baseUrl.searchParams.set("f_TPR", "r604800");

  const htmlPages: string[] = [];
  for (let start = 0; start < target; start += 25) {
    const pageUrl = new URL(baseUrl);
    pageUrl.searchParams.set("start", String(start));
    const html = await fetch(pageUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.linkedin.com/jobs"
      }
    }).then(async (response) => {
      if (!response.ok) throw new Error(`LinkedIn job search failed: ${response.status}`);
      return response.text();
    });
    if (!html.trim()) break;
    htmlPages.push(html);
  }

  const cards = htmlPages.flatMap((html) => html.match(/<li[\s\S]*?<\/li>/gi) ?? []);
  return cards
    .map((card): SearchJobCandidate | null => {
      const title = htmlToText(card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] ?? "");
      const company = htmlToText(card.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] ?? "");
      const location = htmlToText(card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] ?? "");
      const date = card.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1] ?? "";
      const salary = htmlToText(card.match(/job-search-card__salary-info[^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] ?? "");
      const jobUrl = card.match(/base-card__full-link[^>]+href=["']([^"']+)["']/i)?.[1] ?? "";
      if (!title || !company || !jobUrl) return null;

      return {
        source: "LinkedIn",
        company_name: company,
        job_title: title,
        location: location || input.location || null,
        job_url: jobUrl,
        description: `${title} role at ${company}. Open the source page to review the complete job description before selecting.`,
        requirements: input.keywords.slice(0, 8),
        preferred_qualifications: input.industry ? [input.industry] : [],
        salary_range: salary || input.salary_range || null,
        employment_type: null,
        remote_type: input.remote_type || null,
        date_posted: normalizeDate(date),
        application_method: methodFromUrl(jobUrl)
      };
    })
    .filter((job): job is SearchJobCandidate => Boolean(job))
    .slice(0, target);
}

async function fetchGoogleCustomSearchJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const key = process.env.GOOGLE_CUSTOM_SEARCH_API_KEY;
  const cx = process.env.GOOGLE_CUSTOM_SEARCH_CX;
  if (!key || !cx) return [];

  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", key);
  url.searchParams.set("cx", cx);
  url.searchParams.set("num", String(Math.min(input.requested_count, 10)));
  url.searchParams.set("q", buildQuery(input, "site:linkedin.com/jobs OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:myworkdayjobs.com"));

  const data = await fetchJson(url);
  return extractItems(isRecord(data) ? data.items : data)
    .map((item) => (isRecord(item) ? fromWebResult(item, input, "Google Custom Search") : null))
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchBingJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const key = process.env.BING_SEARCH_API_KEY;
  if (!key) return [];

  const url = new URL("https://api.bing.microsoft.com/v7.0/search");
  url.searchParams.set("count", String(Math.min(input.requested_count, 20)));
  url.searchParams.set("q", buildQuery(input, "(site:linkedin.com/jobs OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:myworkdayjobs.com)"));

  const data = await fetchJson(url, { headers: { "Ocp-Apim-Subscription-Key": key } });
  const items = isRecord(data) && isRecord(data.webPages) ? data.webPages.value : [];
  return extractItems(items)
    .map((item) => (isRecord(item) ? fromWebResult(item, input, "Bing Web Search") : null))
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchSerpApiJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) return [];

  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google_jobs");
  url.searchParams.set("api_key", key);
  url.searchParams.set("q", buildQuery(input));
  if (input.location) url.searchParams.set("location", input.location);

  const data = await fetchJson(url);
  const jobs = isRecord(data) ? extractItems(data.jobs_results) : [];

  return jobs
    .map((item) => {
      if (!isRecord(item)) return null;
      const applyOptions = extractItems(item.apply_options);
      const applyOption = applyOptions.find(isRecord);
      const applyUrl = applyOption ? firstString(applyOption, ["link", "url"]) : undefined;
      return fromProviderItem(
        {
          ...item,
          job_url: applyUrl || firstString(item, ["share_link", "job_id"]),
          company_name: firstString(item, ["company_name", "company"]),
          location: firstString(item, ["location"]),
          description: firstString(item, ["description"]),
          date_posted: isRecord(item.detected_extensions) ? item.detected_extensions.posted_at : undefined
        },
        input,
        "SerpAPI Google Jobs",
        applyUrl
      );
    })
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function fetchApprovedEndpoint(input: JobSearchInput, provider: string, urlEnv: string, keyEnv: string): Promise<SearchJobCandidate[]> {
  const endpoint = process.env[urlEnv];
  if (!endpoint) return [];

  const url = new URL(endpoint);
  url.searchParams.set("q", input.target_job_title);
  url.searchParams.set("limit", String(input.requested_count));
  if (input.location) url.searchParams.set("location", input.location);
  if (input.remote_type) url.searchParams.set("remote_type", input.remote_type);
  if (input.experience_level) url.searchParams.set("experience_level", input.experience_level);

  const apiKey = process.env[keyEnv];
  const headers: HeadersInit = { Accept: "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const data = await fetchJson(url, { headers });
  return extractItems(data)
    .map((item) => (isRecord(item) ? fromProviderItem(item, input, provider, endpoint) : null))
    .filter((job): job is SearchJobCandidate => Boolean(job));
}

async function providerJobs(input: JobSearchInput): Promise<SearchJobCandidate[]> {
  const providers = [
    () => fetchRemoteOkJobs(input),
    () => fetchRemotiveJobs(input),
    () => fetchArbeitnowJobs(input),
    () => fetchJobicyJobs(input),
    () => fetchMuseJobs(input),
    () => fetchLinkedInGuestJobs(input),
    () => fetchSerpApiJobs(input),
    () => fetchGoogleCustomSearchJobs(input),
    () => fetchBingJobs(input),
    () => fetchApprovedEndpoint(input, "LinkedIn jobs API", "LINKEDIN_JOBS_API_URL", "LINKEDIN_JOBS_API_KEY")
  ];

  const settled = await Promise.allSettled(providers.map((provider) => provider()));
  return settled.flatMap((result) => {
    if (result.status === "fulfilled") return result.value;
    console.warn("job_search.provider_failed", result.reason);
    return [];
  });
}

function relevantJobCount(jobs: SearchJobCandidate[], input: JobSearchInput) {
  return filterAndRankJobs(dedupeJobs(jobs).filter(hasRealEmployer), input).length;
}

async function progressiveProviderJobs(input: JobSearchInput) {
  const target = discoveryTargetCount(input);
  let jobs = dedupeJobs(await providerJobs(withSearchInput(input, {})));
  if (relevantJobCount(jobs, input) >= target) return jobs;

  for (const variant of expandedSearchInputs(input)) {
    const expanded = await providerJobs(variant);
    jobs = dedupeJobs([...jobs, ...expanded]);
    if (relevantJobCount(jobs, input) >= target) break;
  }

  return jobs;
}

function dedupeJobs(jobs: SearchJobCandidate[]) {
  const seenUrls = new Set<string>();
  const seenListings = new Set<string>();
  return jobs.filter((job) => {
    const urlKey = normalizedJobUrlKey(job);
    const listingKey = jobListingKey(job);
    if ((urlKey && seenUrls.has(urlKey)) || seenListings.has(listingKey)) return false;
    if (urlKey) seenUrls.add(urlKey);
    seenListings.add(listingKey);
    return true;
  });
}

function normalizedJobUrlKey(job: SearchJobCandidate) {
  try {
    const url = new URL(job.job_url);
    return `${url.hostname.replace(/^www\./, "").toLowerCase()}${url.pathname.replace(/\/$/, "").toLowerCase()}`;
  } catch {
    return job.job_url.toLowerCase().split(/[?#]/)[0] ?? "";
  }
}

function jobListingKey(job: SearchJobCandidate) {
  return [job.company_name, job.job_title, job.location ?? ""]
    .join("|")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function hasRealEmployer(job: SearchJobCandidate) {
  const company = job.company_name.trim().toLowerCase();
  if (!company || genericEmployerNames.has(company)) return false;
  try {
    const hostname = new URL(job.job_url).hostname.replace(/^www\./, "").toLowerCase();
    if (hostname.includes("linkedin.com") && company === "linkedin") return false;
    if (hostname.includes("google.com") && company.includes("google")) return false;
    return true;
  } catch {
    return false;
  }
}

function sampleJobs(input: JobSearchInput): SearchJobCandidate[] {
  const baseTitle = input.target_job_title;
  const location = normalizeRequestedLocation(input.location) || "Remote";
  const keywords = input.keywords.length ? input.keywords : ["TypeScript", "React", "Node.js", "PostgreSQL"];

  return [
    {
      source: "Sample compliant search",
      company_name: "BrightPath Software",
      job_title: baseTitle,
      location,
      job_url: "https://example.com/careers/brightpath-workflow-engineer",
      description: `${baseTitle} role building workflow automation products with ${keywords.join(", ")}. Requires product collaboration, secure APIs, measurable delivery, and 5+ years of experience.`,
      requirements: keywords.slice(0, 5),
      preferred_qualifications: ["SaaS experience", "Next.js", "Prisma", "Analytics"],
      salary_range: input.salary_range || "$140,000-$175,000",
      employment_type: "Full-time",
      remote_type: input.remote_type || "remote",
      date_posted: new Date(),
      application_method: "manual" as const
    },
    {
      source: "Sample Greenhouse board",
      company_name: "Harbor Health Tech",
      job_title: `${baseTitle}, Platform`,
      location,
      job_url: "https://boards.greenhouse.io/example/jobs/123456",
      description: `Own backend and frontend systems for healthcare workflow automation. Strong ${keywords.slice(0, 3).join(", ")} experience, API design, security practices, and data modeling required.`,
      requirements: [keywords[0] ?? "TypeScript", keywords[1] ?? "React", "API design", "Security"],
      preferred_qualifications: ["Healthcare technology", "PostgreSQL", "Role-based access control"],
      salary_range: input.salary_range || "$135,000-$165,000",
      employment_type: "Full-time",
      remote_type: input.remote_type || "hybrid",
      date_posted: new Date(),
      application_method: "greenhouse" as const
    },
    {
      source: "Sample Workday portal",
      company_name: "Northwind Financial",
      job_title: `${baseTitle}, Internal Tools`,
      location,
      job_url: "https://example.wd1.myworkdayjobs.com/en-US/northwind/job/987",
      description: `Design internal tools and automation for financial operations. Requires ${keywords.slice(0, 4).join(", ")}, SQL, stakeholder management, and 4+ years of experience.`,
      requirements: [keywords[0] ?? "TypeScript", "SQL", "Stakeholder management", "Internal tools"],
      preferred_qualifications: ["Fintech", "Audit logs", "Compliance workflows"],
      salary_range: input.salary_range || "$130,000-$160,000",
      employment_type: "Full-time",
      remote_type: input.remote_type || "onsite",
      date_posted: new Date(),
      application_method: "workday" as const
    }
  ];
}

export async function searchJobs(input: JobSearchInput, profile: AtsProfile): Promise<SearchJobResult[]> {
  const searchInput = normalizeSearchInput(input);
  if (searchInput.demo) {
    return sampleJobs(searchInput).map((job) => ({
      ...job,
      estimated_match_score: scoreAtsMatch(profile, job).score
    }));
  }
  const target = discoveryTargetCount(searchInput);
  const resultLimit = Math.min(100, Math.max(1, searchInput.requested_count));
  const discoveredJobs = await progressiveProviderJobs(searchInput);
  const uniqueDiscoveredJobs = dedupeJobs(discoveredJobs).filter(hasRealEmployer);
  const rankedJobs = filterAndRankJobs(uniqueDiscoveredJobs, searchInput);
  const supplementaryJobs = rankedJobs.length < target ? supplementaryRankedJobs(uniqueDiscoveredJobs, searchInput, rankedJobs) : [];
  const rawJobs = rankedJobs.length || supplementaryJobs.length ? dedupeJobs([...rankedJobs, ...supplementaryJobs]) : sampleJobs(searchInput);

  const selectedJobs = rawJobs
    .filter((job) =>
      searchInput.excluded_keywords.every((keyword) => !`${job.job_title} ${job.description}`.toLowerCase().includes(keyword.toLowerCase()))
    )
    .slice(0, resultLimit);
  const classifiedJobs = await classifyApplicationMethods(selectedJobs);

  return classifiedJobs.map((job) => ({
      ...job,
      application_method: methodFromUrl(job.job_url) === "company_portal" ? job.application_method : methodFromUrl(job.job_url),
      estimated_match_score: scoreAtsMatch(profile, job).score
    }));
}
