"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, FileText, Search, Send } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { StatusBadge } from "@/components/status-badge";

type Job = {
  id: string;
  company_name: string;
  job_title: string;
  location?: string | null;
  source: string;
  job_url: string;
  description: string;
  requirements: string[];
  preferred_qualifications?: string[];
  estimated_match_score: number;
  application_method: string;
  salary_range?: string | null;
  employment_type?: string | null;
  remote_type?: string | null;
};

const roleSuggestions = [
  "Senior IT Auditor",
  "IT Audit Analyst",
  "Technology Risk Manager",
  "Information Security Analyst",
  "GRC Analyst",
  "SOX ITGC Auditor",
  "Cybersecurity GRC Manager",
  "Internal Audit Manager",
  "Senior Software Engineer",
  "Full Stack Engineer",
  "Product Manager",
  "Data Analyst"
];

const locationSuggestions = [
  "Singapore",
  "Singapore, Singapore",
  "New York, NY",
  "Chicago, IL",
  "San Francisco, CA",
  "Los Angeles, CA",
  "Dallas, TX",
  "Austin, TX",
  "Seattle, WA",
  "Boston, MA",
  "Atlanta, GA",
  "Washington, DC",
  "Dublin, Ireland",
  "London, UK",
  "Toronto, Canada",
  "Sydney, Australia",
  "Melbourne, Australia",
  "Hong Kong",
  "Tokyo, Japan",
  "Dubai, UAE",
  "Mumbai, India",
  "Bengaluru, India",
  "Remote, US",
  "Remote"
];

const locationAliases: Record<string, string> = {
  sg: "Singapore",
  singapore: "Singapore",
  singaporesingapore: "Singapore",
  singaporecity: "Singapore",
  newyork: "New York, NY",
  nyc: "New York, NY",
  newyorkcity: "New York, NY",
  sf: "San Francisco, CA",
  sanfran: "San Francisco, CA",
  bayarea: "San Francisco, CA",
  chicago: "Chicago, IL",
  dallas: "Dallas, TX",
  austin: "Austin, TX",
  seattle: "Seattle, WA",
  boston: "Boston, MA",
  atlanta: "Atlanta, GA",
  washingtondc: "Washington, DC",
  dc: "Washington, DC",
  dublin: "Dublin, Ireland",
  london: "London, UK",
  toronto: "Toronto, Canada",
  sydney: "Sydney, Australia",
  melbourne: "Melbourne, Australia",
  hongkong: "Hong Kong",
  tokyo: "Tokyo, Japan",
  dubai: "Dubai, UAE",
  mumbai: "Mumbai, India",
  bangalore: "Bengaluru, India",
  bengaluru: "Bengaluru, India",
  remoteus: "Remote, US",
  wfh: "Remote"
};

function normalizeSuggestionKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchesSuggestion(option: string, query: string) {
  if (!query.trim()) return false;
  const optionKey = normalizeSuggestionKey(option);
  const queryKey = normalizeSuggestionKey(query);
  return option.toLowerCase().includes(query.toLowerCase()) || optionKey.includes(queryKey) || queryKey.includes(optionKey.slice(0, Math.min(6, optionKey.length)));
}

function suggestionList(options: string[], query: string) {
  return options.filter((option) => matchesSuggestion(option, query)).slice(0, 6);
}

function normalizeLocation(value: string) {
  const key = normalizeSuggestionKey(value);
  return locationAliases[key] ?? value;
}

type JobSearchPayload = {
  target_job_title: FormDataEntryValue | string | null;
  job_description: FormDataEntryValue | string | null;
  location: FormDataEntryValue | string | null;
  remote_type: FormDataEntryValue | string | null;
  experience_level: FormDataEntryValue | string | null;
  salary_range: FormDataEntryValue | string | null;
  industry: FormDataEntryValue | string | null;
  requested_count: number;
  keywords: string[];
  excluded_keywords: string[];
  demo?: boolean;
};

const demoSearchPayload: JobSearchPayload = {
  target_job_title: "Senior Software Engineer",
  job_description: "Build reliable workflow automation products with TypeScript, React, Node.js, PostgreSQL, and close product collaboration.",
  location: "Remote, US",
  remote_type: "remote",
  experience_level: "senior",
  salary_range: "$140,000-$180,000",
  industry: "SaaS",
  requested_count: 3,
  keywords: ["TypeScript", "React", "Node.js", "PostgreSQL", "Workflow automation"],
  excluded_keywords: [],
  demo: true
};

function splitList(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function jobKey(job: Job) {
  return [job.source, job.company_name, job.job_title, job.location ?? "", job.description.slice(0, 90)]
    .join("|")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function JobSearchPanel({ demoMode = false }: { demoMode?: boolean }) {
  const router = useRouter();
  const demoStarted = useRef(false);
  const [titleValue, setTitleValue] = useState(demoMode ? String(demoSearchPayload.target_job_title) : "Senior Software Engineer");
  const [locationValue, setLocationValue] = useState(demoMode ? String(demoSearchPayload.location) : "");
  const [titleFocused, setTitleFocused] = useState(false);
  const [locationFocused, setLocationFocused] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [requestedCount, setRequestedCount] = useState(demoMode ? 3 : 20);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastPayload, setLastPayload] = useState<JobSearchPayload | null>(null);

  async function runSearch(payload: JobSearchPayload, options: { append?: boolean } = {}) {
    options.append ? setLoadingMore(true) : setLoading(true);
    setMessage("");
    const response = await fetch("/api/jobs/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    options.append ? setLoadingMore(false) : setLoading(false);
    if (!response.ok) {
      setMessage(data.error ?? "Search failed");
      return;
    }

    const nextJobs = (data.jobs ?? []) as Job[];
    const mergedJobs = options.append
      ? [...jobs, ...nextJobs].filter((job, index, all) => all.findIndex((candidate) => jobKey(candidate) === jobKey(job)) === index)
      : nextJobs;
    setJobs(mergedJobs);
    setSelected([]);
    setRequestedCount(payload.requested_count);
    setLastPayload(payload);
    setMessage(
      payload.demo
        ? "Demo results are ready. Select a job to generate its tailored resume."
        : mergedJobs.length < payload.requested_count
        ? payload.location
          ? `Showing ${mergedJobs.length} of ${payload.requested_count} requested. CareerPilot kept the search anchored to ${payload.location}; use Try finding more or adjust the role if providers have fewer exact matches.`
          : `Showing ${mergedJobs.length} of ${payload.requested_count} requested. Use Try finding more or adjust the role/location if providers have fewer exact matches.`
        : `Showing ${mergedJobs.length} matching jobs.`
    );
  }

  useEffect(() => {
    if (!demoMode || demoStarted.current) return;
    demoStarted.current = true;
    void runSearch(demoSearchPayload);
  }, [demoMode]);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedLocation = normalizeLocation(locationValue.trim());
    if (normalizedLocation !== locationValue) setLocationValue(normalizedLocation);
    const form = new FormData(event.currentTarget);
    const requested = Number(form.get("requested_count") || 20);
    const payload: JobSearchPayload = {
      target_job_title: titleValue.trim(),
      job_description: form.get("job_description"),
      location: normalizedLocation,
      remote_type: form.get("remote_type"),
      experience_level: form.get("experience_level"),
      salary_range: form.get("salary_range"),
      industry: form.get("industry"),
      requested_count: requested,
      keywords: splitList(form.get("keywords")),
      excluded_keywords: splitList(form.get("excluded_keywords")),
      demo: demoMode
    };
    await runSearch(payload);
  }

  async function findMoreJobs() {
    if (!lastPayload) return;
    await runSearch(
      {
        ...lastPayload,
        requested_count: Math.min(100, Math.max(requestedCount + 20, jobs.length + 20))
      },
      { append: true }
    );
  }

  async function selectJobs() {
    const response = await fetch("/api/jobs/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobIds: selected })
    });
    if (response.ok) {
      router.push("/jobs/selected");
      router.refresh();
      return;
    }
    const data = await response.json().catch(() => ({}));
    setMessage(data.error ?? "Selection failed");
  }

  const titleMatches = suggestionList(roleSuggestions, titleValue);
  const locationMatches = suggestionList(locationSuggestions, locationValue);

  return (
    <div className="space-y-6">
      {demoMode ? (
        <section className="rounded-lg border border-[#a8dec9] bg-[#e6f8f1] p-4 text-ink shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#245f54]">Interactive demo</p>
              <p className="mt-1 font-semibold">Search results are loading from a safe sample set.</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#365d54]">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1"><Search className="h-3.5 w-3.5" /> Search</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1"><FileText className="h-3.5 w-3.5" /> Resume</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1"><Send className="h-3.5 w-3.5" /> Review</span>
            </div>
          </div>
        </section>
      ) : null}
      <form onSubmit={search} className="rounded-lg border border-line bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Job title or role</span>
            <div className="relative mt-1">
              <input
                name="target_job_title"
                required
                value={titleValue}
                onChange={(event) => setTitleValue(event.target.value)}
                onFocus={() => setTitleFocused(true)}
                onBlur={() => window.setTimeout(() => setTitleFocused(false), 120)}
                placeholder="Senior IT Auditor, GRC Analyst, Software Engineer"
                className="focus-ring w-full rounded-md border border-line px-3 py-2"
              />
              {titleFocused && titleMatches.length ? (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-white/70 bg-white/94 shadow-2xl shadow-emerald-950/12 backdrop-blur-2xl">
                  {titleMatches.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setTitleValue(suggestion);
                        setTitleFocused(false);
                      }}
                      className="block w-full px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-field"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Number of jobs</span>
            <input name="requested_count" type="number" min="1" max="100" defaultValue={demoMode ? "3" : "20"} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Location</span>
            <div className="relative mt-1">
              <input
                name="location"
                value={locationValue}
                onChange={(event) => setLocationValue(event.target.value)}
                onFocus={() => setLocationFocused(true)}
                onBlur={() => {
                  setLocationValue((current) => normalizeLocation(current.trim()));
                  window.setTimeout(() => setLocationFocused(false), 120);
                }}
                placeholder="Singapore, New York, NY, or Remote"
                className="focus-ring w-full rounded-md border border-line px-3 py-2"
              />
              {locationFocused && locationMatches.length ? (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-white/70 bg-white/94 shadow-2xl shadow-emerald-950/12 backdrop-blur-2xl">
                  {locationMatches.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setLocationValue(suggestion);
                        setLocationFocused(false);
                      }}
                      className="block w-full px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-field"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </label>
          {[
            ["remote_type", "Remote type"],
            ["experience_level", "Experience level"],
            ["salary_range", "Salary range"],
            ["industry", "Industry"]
          ].map(([name, label]) => (
            <label key={name} className="block">
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input name={name} defaultValue={demoMode ? name === "remote_type" ? "remote" : name === "experience_level" ? "senior" : name === "salary_range" ? "$140,000-$180,000" : name === "industry" ? "SaaS" : "" : ""} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
            </label>
          ))}
          <label className="block md:col-span-3">
            <span className="text-sm font-semibold text-slate-700">Job description</span>
            <textarea name="job_description" rows={3} defaultValue={demoMode ? String(demoSearchPayload.job_description) : ""} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Keywords to include</span>
            <textarea name="keywords" rows={3} defaultValue={demoMode ? "TypeScript\nReact\nNode.js\nPostgreSQL\nWorkflow automation" : "TypeScript\nReact\nNode.js\nPostgreSQL"} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Keywords to exclude</span>
            <textarea name="excluded_keywords" rows={3} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button disabled={loading} className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
            {loading ? "Searching..." : demoMode ? "Refresh demo search" : "Search Jobs"}
          </button>
          {message ? <p className="text-sm text-slate-500">{message}</p> : null}
        </div>
      </form>

      {jobs.length ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">Job Results</h2>
              <p className="mt-1 text-sm text-slate-500">Showing {jobs.length} of {requestedCount} requested roles. Open a card to read the job description before selecting.</p>
            </div>
            <button disabled={!selected.length} onClick={selectJobs} className="focus-ring rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              <CheckCircle2 aria-hidden="true" className="mr-1 inline h-4 w-4" />
              Continue with selected
            </button>
          </div>
          {jobs.map((job) => (
            <article key={job.id} className="rounded-lg border border-line bg-white p-4 shadow-sm transition hover:border-brand/35 hover:shadow-md">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex min-w-0 gap-3">
                  <input
                    aria-label={`Select ${job.job_title} at ${job.company_name}`}
                    type="checkbox"
                    checked={selected.includes(job.id)}
                    onChange={(event) => setSelected((current) => (event.target.checked ? [...current, job.id] : current.filter((id) => id !== job.id)))}
                    className="mt-1 h-4 w-4 rounded border-line text-brand"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{job.job_title}</p>
                    <p className="text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <StatusBadge value={job.application_method} />
                      <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">{job.source}</span>
                      <a href={job.job_url} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-brand hover:bg-field">
                        Open source
                        <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                      </a>
                      {job.salary_range ? <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">{job.salary_range}</span> : null}
                      {job.remote_type ? <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">{job.remote_type}</span> : null}
                    </div>
                  </div>
                </div>
                <AtsMeter score={job.estimated_match_score} />
              </div>
              <details className="mt-4 rounded-md border border-line bg-field/70 px-3 py-2">
                <summary className="cursor-pointer text-sm font-semibold text-brand">View job description</summary>
                <div className="mt-3 space-y-3 text-sm leading-6 text-slate-700">
                  <p>{job.description}</p>
                  {job.requirements?.length ? (
                    <div>
                      <p className="font-semibold text-ink">Requirements</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {job.requirements.slice(0, 8).map((requirement) => <li key={requirement}>{requirement}</li>)}
                      </ul>
                    </div>
                  ) : null}
                  {job.preferred_qualifications?.length ? (
                    <div>
                      <p className="font-semibold text-ink">Preferred</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {job.preferred_qualifications.slice(0, 6).map((qualification) => <li key={qualification}>{qualification}</li>)}
                      </ul>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <a href={job.job_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand">
                      Open original source
                      <ExternalLink aria-hidden="true" className="h-4 w-4" />
                    </a>
                    <a href={`/jobs/${job.id}`} className="inline-flex font-semibold text-brand">Open full job record</a>
                  </div>
                </div>
              </details>
            </article>
          ))}
          {jobs.length < requestedCount ? (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-line bg-white/72 p-4">
              <button type="button" disabled={loadingMore || loading || !lastPayload} onClick={findMoreJobs} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field disabled:opacity-50">
                {loadingMore ? "Finding more..." : "Try finding more"}
              </button>
              <p className="text-sm text-slate-600">Runs a broader pass and appends new unique roles when providers return them.</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
