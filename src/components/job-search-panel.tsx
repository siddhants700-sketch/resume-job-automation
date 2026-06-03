"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AtsMeter } from "@/components/ats-meter";
import { StatusBadge } from "@/components/status-badge";

type Job = {
  id: string;
  company_name: string;
  job_title: string;
  location?: string | null;
  source: string;
  description: string;
  requirements: string[];
  preferred_qualifications?: string[];
  estimated_match_score: number;
  application_method: string;
  salary_range?: string | null;
  employment_type?: string | null;
  remote_type?: string | null;
};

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

export function JobSearchPanel() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [requestedCount, setRequestedCount] = useState(20);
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
      mergedJobs.length < payload.requested_count
        ? `Showing ${mergedJobs.length} of ${payload.requested_count} requested. Use Try finding more to broaden the pass, or adjust title/location if the source has fewer exact matches.`
        : `Showing ${mergedJobs.length} matching jobs.`
    );
  }

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const requested = Number(form.get("requested_count") || 20);
    const payload: JobSearchPayload = {
      target_job_title: form.get("target_job_title"),
      job_description: form.get("job_description"),
      location: form.get("location"),
      remote_type: form.get("remote_type"),
      experience_level: form.get("experience_level"),
      salary_range: form.get("salary_range"),
      industry: form.get("industry"),
      requested_count: requested,
      keywords: splitList(form.get("keywords")),
      excluded_keywords: splitList(form.get("excluded_keywords"))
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

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="rounded-lg border border-line bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Job title or role</span>
            <input name="target_job_title" required defaultValue="Senior Software Engineer" className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Number of jobs</span>
            <input name="requested_count" type="number" min="20" max="100" defaultValue="20" className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          {[
            ["location", "Location"],
            ["remote_type", "Remote type"],
            ["experience_level", "Experience level"],
            ["salary_range", "Salary range"],
            ["industry", "Industry"]
          ].map(([name, label]) => (
            <label key={name} className="block">
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input name={name} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
            </label>
          ))}
          <label className="block md:col-span-3">
            <span className="text-sm font-semibold text-slate-700">Job description</span>
            <textarea name="job_description" rows={3} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Keywords to include</span>
            <textarea name="keywords" rows={3} defaultValue={"TypeScript\nReact\nNode.js\nPostgreSQL"} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Keywords to exclude</span>
            <textarea name="excluded_keywords" rows={3} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
          </label>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button disabled={loading} className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
            {loading ? "Searching..." : "Search Jobs"}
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
              Select Jobs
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
                  <a href={`/jobs/${job.id}`} className="inline-flex font-semibold text-brand">Open full job record</a>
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
