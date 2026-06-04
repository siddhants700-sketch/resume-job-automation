"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, Download, ExternalLink, FileText, Play, ShieldCheck, Square, WandSparkles, X } from "lucide-react";
import { AtsMeter } from "@/components/ats-meter";
import { publishBatchProgress, type BatchProgress } from "@/components/batch-progress-tracker";
import { hasResumeRequirementDetails, ResumeRequirementsModal, type ResumeRequirementDetails } from "@/components/resume-requirements-modal";
import { StatusBadge } from "@/components/status-badge";

type SelectedJobItem = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  source: string;
  jobUrl: string;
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
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [requirements, setRequirements] = useState<ResumeRequirementDetails | null>(null);
  const [pendingGeneration, setPendingGeneration] = useState<{ jobIds: string[]; successText: string; continueBatch: boolean } | null>(null);
  const selectedJobs = useMemo(() => jobs.filter((job) => selected.includes(job.id)), [jobs, selected]);
  const selectedResumeJobs = selectedJobs.filter((job) => job.resumeId);
  const allSelected = selected.length === jobs.length && jobs.length > 0;

  function updateProgress(nextProgress: BatchProgress | null) {
    setProgress(nextProgress);
    publishBatchProgress(nextProgress);
  }

  function toggleAll() {
    setSelected(allSelected ? [] : jobs.map((job) => job.id));
  }

  function toggleJob(jobId: string) {
    setSelected((current) => (current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]));
  }

  async function generateResumes(targetJobs: SelectedJobItem[], successText = "Resume generation finished", options: { continueBatch?: boolean } = {}) {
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
            successText,
            continueBatch: Boolean(options.continueBatch)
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
    const generated = await generateResumes(pendingJobs, pending.successText, { continueBatch: pending.continueBatch });
    if (generated && pending.continueBatch) {
      setWorking(true);
      await sendApprovedBatch();
    }
  }

  async function pollRun(runId: string, total: number) {
    for (let attempt = 0; attempt < 90; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      const response = await fetch(`/api/autopilot/runs/${runId}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProgress((current) => {
          if (!current) return current;
          const nextProgress = { ...current, status: "check_failed", message: data.error ?? "Could not read run progress." };
          publishBatchProgress(nextProgress);
          return nextProgress;
        });
        return;
      }

      const results = Array.isArray(data.results) ? data.results : [];
      const completed = results.length;
      const submitted = results.filter((item: { status?: string }) => item.status === "submitted").length;
      const needsInfo = results.filter((item: { status?: string }) => item.status === "needs_user_info").length;
      const failed = results.filter((item: { status?: string }) => item.status === "failed").length;
      const percent = total ? Math.min(100, Math.round((completed / total) * 100)) : 0;
      updateProgress({
        total,
        completed,
        submitted,
        needsInfo,
        failed,
        percent,
        status: typeof data.status === "string" ? data.status : "running",
        message: data.status === "complete" ? "Batch finished." : "CareerPilot is working through the selected jobs.",
        runId
      });

      if (data.status === "complete" || data.status === "failed") {
        router.refresh();
        return;
      }
    }
  }

  async function sendApprovedBatch() {
    setMessage("Starting batch...");
    setWorking(true);
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization: authorizationText, jobIds: selected })
    });
    const data = await response.json().catch(() => ({}));
    setWorking(false);
    setMessage(response.ok ? data.message : data.error ?? "Batch approval failed");
    if (response.ok) {
      const total = Number(data.attemptableJobs ?? selectedJobs.length);
      const runId = typeof data.runner?.runId === "string" ? data.runner.runId : undefined;
      const runnerStatus = typeof data.runner?.status === "string" ? data.runner.status : "prepared";
      updateProgress({
        total,
        completed: runnerStatus === "queued" ? 0 : total,
        submitted: 0,
        needsInfo: 0,
        failed: 0,
        percent: runnerStatus === "queued" ? 0 : 100,
        status: runnerStatus,
        message: runId ? "Batch sent to automation runner." : data.runner?.message ?? "Batch prepared. Check runner settings if it does not start.",
        runId
      });
      if (runId) void pollRun(runId, total);
    }
    router.refresh();
  }

  async function startApprovedBatch() {
    if (!selectedJobs.length) {
      setMessage("Select at least one job first.");
      return;
    }
    setApprovalOpen(false);
    setWorking(true);
    updateProgress(null);
    setMessage("Preparing selected jobs...");

    const missingResumeJobs = selectedJobs.filter((job) => !job.resumeId);
    if (missingResumeJobs.length) {
      const generated = await generateResumes(missingResumeJobs, "Missing resumes generated", { continueBatch: true });
      if (!generated) {
        setWorking(false);
        return;
      }
      setWorking(true);
    }

    await sendApprovedBatch();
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
              disabled={working || !selected.length}
              onClick={() => generateResumes(selectedJobs)}
              className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105 disabled:opacity-50"
            >
              <WandSparkles aria-hidden="true" className="h-4 w-4" />
              Generate selected
            </button>
            <button
              type="button"
              disabled={working || !selected.length}
              onClick={() => setApprovalOpen(true)}
              className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105 disabled:opacity-50"
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              Approve & Start
            </button>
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
        {progress ? (
          <div className="mt-4 rounded-2xl border border-white/70 bg-white/60 p-4 shadow-inner backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="font-semibold text-ink">{progress.percent}% complete</p>
              <p className="text-slate-600">
                {progress.completed}/{progress.total} checked · {progress.submitted} submitted · {progress.needsInfo} need info · {progress.failed} failed
              </p>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200/80">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#2f7669,#8fd7c2)] transition-all" style={{ width: `${progress.percent}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{progress.message}</p>
            {progress.runId ? <p className="mt-1 text-xs text-slate-500">Run ID: {progress.runId}</p> : null}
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
                      <a href={job.jobUrl} target="_blank" rel="noreferrer" className="focus-ring inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-brand hover:bg-field">
                        {job.source || "Open source"}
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
                    disabled={working}
                    onClick={() => generateResumes([job])}
                    className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-50"
                  >
                    <FileText aria-hidden="true" className="h-4 w-4" />
                    {job.resumeId ? "Regenerate resume" : "Generate resume"}
                  </button>
                  {job.resumeId ? (
                    <>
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
      {approvalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-white/70 bg-white/92 p-5 shadow-2xl shadow-emerald-950/20 backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#13231f] text-white">
                  <ShieldCheck aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Batch permission</p>
                  <h3 className="mt-1 text-xl font-semibold text-ink">Approve {selectedJobs.length} selected job{selectedJobs.length === 1 ? "" : "s"}?</h3>
                </div>
              </div>
              <button type="button" onClick={() => setApprovalOpen(false)} className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-slate-600 hover:bg-field" aria-label="Close">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-6 text-slate-700">
              <p>CareerPilot will generate any missing resumes, send the selected jobs to the automation runner, and fill saved profile details where it can.</p>
              <p>If a portal needs login, OTP, CAPTCHA, or account verification, CareerPilot will open the official job site through the Chrome companion so the user can finish that step.</p>
              <p>It will not submit the same already-applied job twice.</p>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setApprovalOpen(false)} className="focus-ring glass-secondary px-4 py-2.5 text-sm font-semibold hover:bg-white">
                Cancel
              </button>
              <button type="button" onClick={startApprovedBatch} className="focus-ring glass-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold hover:brightness-105">
                <Play aria-hidden="true" className="h-4 w-4" />
                Approve & Start
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
