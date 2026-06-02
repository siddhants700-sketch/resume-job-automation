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
  estimated_match_score: number;
  application_method: string;
  salary_range?: string | null;
};

function splitList(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function JobSearchPanel() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = {
      target_job_title: form.get("target_job_title"),
      job_description: form.get("job_description"),
      location: form.get("location"),
      remote_type: form.get("remote_type"),
      experience_level: form.get("experience_level"),
      salary_range: form.get("salary_range"),
      industry: form.get("industry"),
      requested_count: Number(form.get("requested_count") || 10),
      keywords: splitList(form.get("keywords")),
      excluded_keywords: splitList(form.get("excluded_keywords"))
    };
    const response = await fetch("/api/jobs/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setMessage(data.error ?? "Search failed");
      return;
    }
    setJobs(data.jobs ?? []);
    setSelected([]);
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
              <p className="mt-1 text-sm text-slate-500">CareerPilot expands the search automatically when fewer than 20 jobs come back.</p>
            </div>
            <button disabled={!selected.length} onClick={selectJobs} className="focus-ring rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              Select Jobs
            </button>
          </div>
          {jobs.map((job) => (
            <label key={job.id} className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
              <div className="flex gap-3">
                <input
                  type="checkbox"
                  checked={selected.includes(job.id)}
                  onChange={(event) => setSelected((current) => (event.target.checked ? [...current, job.id] : current.filter((id) => id !== job.id)))}
                  className="mt-1 h-4 w-4 rounded border-line text-brand"
                />
                <div>
                  <p className="font-semibold text-ink">{job.job_title}</p>
                  <p className="text-sm text-slate-600">{job.company_name} - {job.location ?? "Location not listed"}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge value={job.application_method} />
                    <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">{job.source}</span>
                    {job.salary_range ? <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">{job.salary_range}</span> : null}
                  </div>
                </div>
              </div>
              <AtsMeter score={job.estimated_match_score} />
            </label>
          ))}
        </section>
      ) : null}
    </div>
  );
}
