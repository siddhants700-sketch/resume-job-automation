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
  estimated_match_score: number;
  application_method: string;
  status: string;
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
              <div className="mt-2 flex gap-2">
                <StatusBadge value={job.status} />
                <StatusBadge value={job.application_method} />
              </div>
            </div>
          </div>
          <AtsMeter score={job.estimated_match_score} />
        </label>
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
