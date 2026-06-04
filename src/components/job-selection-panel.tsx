"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { StatusBadge } from "@/components/status-badge";

type Job = {
  id: string;
  company_name: string;
  job_title: string;
  location?: string | null;
  job_url: string;
  source: string;
  description: string;
  requirements: string[];
  preferred_qualifications: string[];
  estimated_match_score: number;
  application_method: string;
  status: string;
  salary_range?: string | null;
  remote_type?: string | null;
};

export function JobSelectionPanel({ jobs }: { jobs: Job[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  async function selectJobs() {
    const response = await fetch("/api/jobs/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobIds: selected })
    });
    setMessage(response.ok ? "Jobs selected" : "Selection failed");
    if (response.ok) {
      router.push("/jobs/selected");
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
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
                  <StatusBadge value={job.status} />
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
              <a href={job.job_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand">
                Open original source
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </a>
              {job.requirements.length ? (
                <div>
                  <p className="font-semibold text-ink">Requirements</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {job.requirements.slice(0, 8).map((requirement) => <li key={requirement}>{requirement}</li>)}
                  </ul>
                </div>
              ) : null}
              {job.preferred_qualifications.length ? (
                <div>
                  <p className="font-semibold text-ink">Preferred</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {job.preferred_qualifications.slice(0, 6).map((qualification) => <li key={qualification}>{qualification}</li>)}
                  </ul>
                </div>
              ) : null}
            </div>
          </details>
        </article>
      ))}
      <div className="flex items-center gap-3">
        <button disabled={!selected.length} onClick={selectJobs} className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Select Jobs
        </button>
        {message ? <p className="text-sm text-slate-500">{message}</p> : null}
      </div>
    </div>
  );
}
