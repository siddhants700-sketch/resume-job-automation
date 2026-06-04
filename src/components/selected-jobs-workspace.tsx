"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, Download, FileText, Play, RefreshCcw, Square, WandSparkles } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { StatusBadge } from "@/components/status-badge";

type SelectedJobItem = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  description: string;
  status: string;
  score: number;
  resumeId: string | null;
  applicationStatus: string | null;
};

function downloadResume(resumeId: string, format: "pdf" | "word") {
  const link = document.createElement("a");
  link.href = `/api/resume/${resumeId}/download${format === "word" ? "?format=word" : ""}`;
  link.target = "_blank";
  link.rel = "noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function SelectedJobsWorkspace({ jobs, authorizationText }: { jobs: SelectedJobItem[]; authorizationText: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(jobs.map((job) => job.id));
  const [format, setFormat] = useState<"pdf" | "word">("pdf");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const selectedJobs = useMemo(() => jobs.filter((job) => selected.includes(job.id)), [jobs, selected]);
  const selectedResumeJobs = selectedJobs.filter((job) => job.resumeId);
  const allSelected = selected.length === jobs.length && jobs.length > 0;

  function toggleAll() {
    setSelected(allSelected ? [] : jobs.map((job) => job.id));
  }

  function toggleJob(jobId: string) {
    setSelected((current) => (current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]));
  }

  async function runSequentially(label: string, targetJobs: SelectedJobItem[], endpointForJob: (job: SelectedJobItem) => string, successText: string) {
    if (!targetJobs.length) {
      setMessage("Select at least one job first.");
      return;
    }
    setWorking(true);
    setMessage(`${label} 0 of ${targetJobs.length}...`);
    let completed = 0;
    const failures: string[] = [];

    for (const job of targetJobs) {
      setMessage(`${label} ${completed + 1} of ${targetJobs.length}: ${job.title}`);
      const response = await fetch(endpointForJob(job), {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        failures.push(`${job.title}: ${data.error ?? "failed"}`);
      }
      completed += 1;
    }

    setWorking(false);
    setMessage(failures.length ? `${successText}, but ${failures.length} failed. ${failures[0]}` : successText);
    router.refresh();
  }

  async function approveBatch() {
    if (!selectedJobs.length) {
      setMessage("Select at least one job first.");
      return;
    }
    if (!window.confirm(`Approve CareerPilot to attempt ${selectedJobs.length} selected job${selectedJobs.length === 1 ? "" : "s"} in this batch?`)) return;
    setWorking(true);
    setMessage("Approving batch...");
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization: authorizationText, jobIds: selected })
    });
    const data = await response.json().catch(() => ({}));
    setWorking(false);
    setMessage(response.ok ? data.message : data.error ?? "Batch approval failed");
    router.refresh();
  }

  function downloadSelected() {
    if (!selectedResumeJobs.length) {
      setMessage("Selected jobs need generated resumes before download.");
      return;
    }
    setMessage(`Starting ${selectedResumeJobs.length} ${format === "pdf" ? "PDF" : "Word"} download${selectedResumeJobs.length === 1 ? "" : "s"}...`);
    selectedResumeJobs.forEach((job, index) => {
      window.setTimeout(() => {
        if (job.resumeId) downloadResume(job.resumeId, format);
      }, index * 250);
    });
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-white/60 bg-white/80 p-4 shadow-sm backdrop-blur-xl">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <button
            type="button"
            onClick={toggleAll}
            className="focus-ring inline-flex w-fit items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field"
          >
            {allSelected ? <CheckSquare aria-hidden="true" className="h-4 w-4" /> : <Square aria-hidden="true" className="h-4 w-4" />}
            {allSelected ? "Clear all" : "Select all"}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={working || !selected.length}
              onClick={() => runSequentially("Generating", selectedJobs, (job) => `/api/resume/generate/${job.id}`, "Resume generation finished")}
              className="focus-ring inline-flex items-center gap-2 rounded-md bg-[#13231f] px-3 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
            >
              <WandSparkles aria-hidden="true" className="h-4 w-4" />
              Generate selected
            </button>
            <button
              type="button"
              disabled={working || !selected.length}
              onClick={() => runSequentially("Adding to batch", selectedJobs, (job) => `/api/applications/prepare/${job.id}`, "Selected jobs added to batch")}
              className="focus-ring inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field disabled:opacity-50"
            >
              <RefreshCcw aria-hidden="true" className="h-4 w-4" />
              Add to batch
            </button>
            <button
              type="button"
              disabled={working || !selected.length}
              onClick={approveBatch}
              className="focus-ring inline-flex items-center gap-2 rounded-md bg-[#2f7669] px-3 py-2 text-sm font-semibold text-white hover:bg-[#265f55] disabled:opacity-50"
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              Approve batch
            </button>
            <div className="inline-flex overflow-hidden rounded-md border border-line bg-white">
              <select value={format} onChange={(event) => setFormat(event.target.value as "pdf" | "word")} className="focus-ring border-0 bg-white px-3 py-2 text-sm font-semibold text-ink">
                <option value="pdf">PDF</option>
                <option value="word">Word</option>
              </select>
              <button type="button" disabled={working || !selectedResumeJobs.length} onClick={downloadSelected} className="focus-ring inline-flex items-center gap-2 border-l border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-field disabled:opacity-50">
                <Download aria-hidden="true" className="h-4 w-4" />
                Download
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {selected.length} of {jobs.length} selected. Downloads include only jobs with generated resumes.
        </p>
        {message ? <p className="mt-2 text-sm font-semibold text-[#2f7669]">{message}</p> : null}
      </section>

      <div className="space-y-3">
        {jobs.map((job) => {
          const checked = selected.includes(job.id);
          return (
            <article key={job.id} className="rounded-lg border border-line bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex gap-3">
                  <input
                    aria-label={`Select ${job.title}`}
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleJob(job.id)}
                    className="mt-1 h-4 w-4 rounded border-line text-brand"
                  />
                  <div>
                    <Link href={`/jobs/${job.id}`} className="font-semibold text-ink hover:text-brand">
                      {job.title}
                    </Link>
                    <p className="text-sm text-slate-600">{job.company} - {job.location ?? "Location not listed"}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <StatusBadge value={job.status} />
                      <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                        Resume {job.resumeId ? "ready" : "needed"}
                      </span>
                      {job.applicationStatus ? <StatusBadge value={job.applicationStatus} /> : null}
                    </div>
                  </div>
                </div>
                <AtsMeter score={job.score} />
              </div>

              <details className="mt-4 rounded-md border border-line bg-field px-3 py-2 text-sm leading-6 text-slate-700">
                <summary className="cursor-pointer font-semibold text-ink">Read job description and actions</summary>
                <p className="mt-2 whitespace-pre-wrap">{job.description}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => runSequentially("Generating", [job], (target) => `/api/resume/generate/${target.id}`, "Resume generation finished")}
                    className="focus-ring inline-flex items-center gap-2 rounded-md bg-[#13231f] px-3 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
                  >
                    <FileText aria-hidden="true" className="h-4 w-4" />
                    {job.resumeId ? "Regenerate resume" : "Generate resume"}
                  </button>
                  {job.resumeId ? (
                    <>
                      <button type="button" onClick={() => job.resumeId && downloadResume(job.resumeId, "pdf")} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-field">
                        PDF
                      </button>
                      <button type="button" onClick={() => job.resumeId && downloadResume(job.resumeId, "word")} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-field">
                        Word
                      </button>
                    </>
                  ) : null}
                  <a href={job.id ? `/jobs/${job.id}` : "#"} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-field">
                    Full job page
                  </a>
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </div>
  );
}
