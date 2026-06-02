import { type AtsProfile, scoreAtsMatch } from "@/lib/ats";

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

function methodFromUrl(url: string): SearchJobResult["application_method"] {
  const lower = url.toLowerCase();
  if (lower.includes("linkedin")) return "easy_apply";
  if (lower.includes("workday")) return "workday";
  if (lower.includes("greenhouse")) return "greenhouse";
  if (lower.includes("lever")) return "lever";
  if (lower.includes("careers") || lower.includes("jobs")) return "company_portal";
  return "manual";
}

function sampleJobs(input: JobSearchInput) {
  const baseTitle = input.target_job_title;
  const location = input.location || "Remote, US";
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
      location: input.location || "Chicago, IL",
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
  // Connect official job board APIs or safe search providers here. Never scrape portals or bypass restrictions.
  const providerConfigured =
    Boolean(process.env.SERPAPI_API_KEY) ||
    Boolean(process.env.BING_SEARCH_API_KEY) ||
    Boolean(process.env.GOOGLE_CUSTOM_SEARCH_API_KEY);

  const rawJobs = sampleJobs(input);

  if (providerConfigured) {
    // Keep this placeholder explicit so production work routes through approved API clients and terms review.
    rawJobs[0].source = "Configured search provider placeholder";
  }

  return rawJobs
    .slice(0, input.requested_count)
    .filter((job) =>
      input.excluded_keywords.every((keyword) => !`${job.job_title} ${job.description}`.toLowerCase().includes(keyword.toLowerCase()))
    )
    .map((job) => ({
      ...job,
      application_method: methodFromUrl(job.job_url) === "company_portal" ? job.application_method : methodFromUrl(job.job_url),
      estimated_match_score: scoreAtsMatch(profile, job).score
    }));
}
