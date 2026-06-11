"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, CircleStop, Download, ExternalLink, FileText, Play, Square, WandSparkles } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { isActiveBatchProgress, stopBatchRun, useBatchProgressState } from "@/components/batch-progress-tracker";
import { hasResumeRequirementDetails, ResumeRequirementsModal, type ResumeRequirementDetails } from "@/components/resume-requirements-modal";
import { StatusBadge } from "@/components/status-badge";
import { friendlySourceLabel } from "@/lib/job-source.mjs";

type SelectedJobItem = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  source: string;
  jobUrl: string;
  description: string;
  status: string;
  applicationMethod?: string | null;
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

export function SelectedJobsWorkspace({ jobs }: { jobs: SelectedJobItem[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(jobs.map((job) => job.id));
  const [format, setFormat] = useState<"pdf" | "word">("pdf");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [requirements, setRequirements] = useState<ResumeRequirementDetails | null>(null);
  const [pendingGeneration, setPendingGeneration] = useState<{ jobIds: string[]; successText: string } | null>(null);
  const globalProgress = useBatchProgressState();
  const selectedJobs = useMemo(() => jobs.filter((job) => selected.includes(job.id)), [jobs, selected]);
  const selectedResumeJobs = selectedJobs.filter((job) => job.resumeId);
  const allSelected = selected.length === jobs.length && jobs.length > 0;
  const visibleProgress = globalProgress;
  const batchRunning = isActiveBatchProgress(visibleProgress);
  const autopilotHref = selected.length ? `/autopilot?jobIds=${encodeURIComponent(selected.join(","))}#approve-batch` : "/autopilot#approve-batch";

  function toggleAll() {
    setSelected(allSelected ? [] : jobs.map((job) => job.id));
  }

  function toggleJob(jobId: string) {
    setSelected((current) => (current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]));
  }

  async function generateResumes(targetJobs: SelectedJobItem[], successText = "Resume generation finished") {
    if (!targetJobs.length) {
      setMessage("Select at least one job first.");
      return false;
    }
    setWorking(true);
    setMessage(`Generating 0 of ${targetJobs.length}...`);
    let completed = 0;
    const failures: string[] = [];

    for (const job of targetJobs) {
      setMessage(`Generating ${completed + 1} of ${targetJobs.length}: ${job.title}`);
      const response = await fetch(`/api/resume/generate/${job.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (response.status === 422 && hasResumeRequirementDetails(data.details)) {
          setRequirements(data.details);
          setPendingGeneration({
            jobIds: targetJobs.slice(completed).map((item) => item.id),
            successText
          });
          setWorking(false);
          setMessage("Add the missing resume details, then CareerPilot will continue generating.");
          return false;
        }
        failures.push(`${job.title}: ${data.error ?? "failed"}`);
      }
      completed += 1;
    }

    setWorking(false);
    setMessage(failures.length ? `${successText}, but ${failures.length} failed. ${failures[0]}` : successText);
    router.refresh();
    return failures.length === 0;
  }

  async function continuePendingGeneration() {
    const pending = pendingGeneration;
    setRequirements(null);
    setPendingGeneration(null);
    setMessage("Details saved. Generating now...");
    router.refresh();
    if (!pending) return;

    const pendingJobs = jobs.filter((job) => pending.jobIds.includes(job.id));
    await generateResumes(pendingJobs, pending.successText);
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

  async function stopCurrentBatch() {
    if (!visibleProgress) return;
    setStopping(true);
    await stopBatchRun(visibleProgress);
    setStopping(false);
    setMessage("Batch stopped. CareerPilot will not start another job from this run.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <section id="batch-controls" className="glass-panel scroll-mt-40 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <button
            type="button"
            onClick={toggleAll}
            className="focus-ring glass-secondary inline-flex w-fit items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-white"
          >
            {allSelected ? <CheckSquare aria-hidden="true" className="h-4 w-4" /> : <Square aria-hidden="true" className="h-4 w-4" />}
            {allSelected ? "Clear all" : "Select all"}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={working || batchRunning || !selected.length}
              onClick={() => generateResumes(selectedJobs)}
              className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105 disabled:opacity-50"
            >
              <WandSparkles aria-hidden="true" className="h-4 w-4" />
              Generate selected
            </button>
            {batchRunning ? (
              <button type="button" disabled className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold opacity-50">
                <Play aria-hidden="true" className="h-4 w-4" />
                Batch running
              </button>
            ) : !selected.length ? (
              <button type="button" disabled className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold opacity-50">
                <Play aria-hidden="true" className="h-4 w-4" />
                Select jobs first
              </button>
            ) : (
              <Link href={autopilotHref} className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105">
                <Play aria-hidden="true" className="h-4 w-4" />
                Approve in Autopilot
              </Link>
            )}
            <div className="glass-secondary inline-flex overflow-hidden rounded-full">
              <select value={format} onChange={(event) => setFormat(event.target.value as "pdf" | "word")} className="focus-ring border-0 bg-transparent px-3 py-2 text-sm font-semibold text-ink">
                <option value="pdf">PDF</option>
                <option value="word">Word</option>
              </select>
              <button type="button" disabled={working || !selectedResumeJobs.length} onClick={downloadSelected} className="focus-ring inline-flex items-center gap-2 border-l border-white/60 px-3 py-2 text-sm font-semibold text-ink hover:bg-white/70 disabled:opacity-50">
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
        {visibleProgress ? (
          <div className="mt-4 rounded-2xl border border-white/70 bg-white/60 p-4 shadow-inner backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="font-semibold text-ink">{visibleProgress.percent}% complete</p>
              <p className="text-slate-600">
                {visibleProgress.completed}/{visibleProgress.total} checked · {visibleProgress.submitted} applied · {visibleProgress.needsInfo} need input · {visibleProgress.failed} unable
              </p>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200/80">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#2f7669,#8fd7c2)] transition-all" style={{ width: `${visibleProgress.percent}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{visibleProgress.message}</p>
            {batchRunning ? (
              <button
                type="button"
                disabled={stopping}
                onClick={stopCurrentBatch}
                className="focus-ring mt-3 inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
              >
                <CircleStop aria-hidden="true" className="h-4 w-4" />
                {stopping ? "Stopping..." : "Stop batch"}
              </button>
            ) : null}
            {visibleProgress.runId ? <p className="mt-1 text-xs text-slate-500">Run ID: {visibleProgress.runId}</p> : null}
          </div>
        ) : null}
      </section>

      <div className="space-y-3">
        {jobs.map((job) => {
          const checked = selected.includes(job.id);
          return (
            <article key={job.id} className="rounded-2xl border border-white/65 bg-white/64 p-4 shadow-[0_18px_55px_rgba(15,31,27,0.08)] backdrop-blur-xl">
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
                      {job.applicationMethod ? <StatusBadge value={job.applicationMethod} /> : null}
                      <a href={job.jobUrl} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-brand hover:bg-field">
                        View posting on {friendlySourceLabel(job.source)}
                        <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                      </a>
                      <span className="rounded-md border border-line bg-field px-2 py-1 text-xs font-semibold text-slate-600">
                        Resume {job.resumeId ? "ready" : "needed"}
                      </span>
                      {job.applicationStatus ? <StatusBadge value={job.applicationStatus} /> : null}
                    </div>
                  </div>
                </div>
                <AtsMeter score={job.score} />
              </div>

              <details className="mt-4 rounded-2xl border border-white/65 bg-white/56 px-3 py-2 text-sm leading-6 text-slate-700 backdrop-blur-xl">
                <summary className="cursor-pointer font-semibold text-ink">Read job description and actions</summary>
                <p className="mt-2 whitespace-pre-wrap">{job.description}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={job.jobUrl} target="_blank" rel="noreferrer" className="focus-ring glass-secondary inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold hover:bg-white">
                    Open original source
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    disabled={working || batchRunning}
                    onClick={() => generateResumes([job])}
                    className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50"
                  >
                    <FileText aria-hidden="true" className="h-4 w-4" />
                    {job.resumeId ? "Regenerate resume" : "Generate resume"}
                  </button>
                  {job.resumeId ? (
                    <>
                      <Link href={`/resumes/${job.resumeId}`} className="focus-ring glass-primary px-3 py-2 text-xs font-semibold hover:brightness-105">
                        View resume
                      </Link>
                      <button type="button" onClick={() => job.resumeId && downloadResume(job.resumeId, "pdf")} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                        PDF
                      </button>
                      <button type="button" onClick={() => job.resumeId && downloadResume(job.resumeId, "word")} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                        Word
                      </button>
                    </>
                  ) : null}
                  <a href={job.id ? `/jobs/${job.id}` : "#"} className="focus-ring glass-secondary px-3 py-2 text-xs font-semibold hover:bg-white">
                    Full job page
                  </a>
                </div>
              </details>
            </article>
          );
        })}
      </div>

      {requirements ? (
        <ResumeRequirementsModal
          requirements={requirements}
          onCancel={() => {
            setRequirements(null);
            setPendingGeneration(null);
          }}
          onSaved={continuePendingGeneration}
        />
      ) : null}
    </div>
  );
}
