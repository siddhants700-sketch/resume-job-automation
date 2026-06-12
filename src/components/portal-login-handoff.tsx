"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, ShieldCheck, X } from "lucide-react";
import { publishBatchProgress, type BatchProgress } from "@/components/batch-progress-tracker";

type PortalLoginHandoffProps = {
  draftId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  portal: string;
  handoffUrl: string;
  reason: string;
};

function portalLabel(value: string) {
  const text = value.replace(/_/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Job portal";
}

export function PortalLoginHandoff({ draftId, jobId, jobTitle, company, portal, handoffUrl, reason }: PortalLoginHandoffProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [message, setMessage] = useState("");
  const [retrying, setRetrying] = useState(false);
  const label = portalLabel(portal);

  function updateProgress(progress: BatchProgress | null) {
    publishBatchProgress(progress);
  }

  function openPortal() {
    setStarted(true);
    window.open(handoffUrl, "_blank", "noopener,noreferrer");
  }

  async function retryAutomation() {
    setRetrying(true);
    setMessage("Restarting this job...");
    const authorization = `I approve CareerPilot to retry ${jobTitle} at ${company} after I completed the portal sign-in handoff for ${label}.`;
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization, jobIds: [jobId], draftId })
    });
    const data = await response.json().catch(() => ({}));
    setRetrying(false);
    setMessage(response.ok ? data.message : data.error ?? "Could not restart this job.");

    if (response.ok) {
      const runId = typeof data.runner?.runId === "string" ? data.runner.runId : undefined;
      const runnerStatus = typeof data.runner?.status === "string" ? data.runner.status : "prepared";
      const total = Number(data.attemptableJobs ?? 1);
      updateProgress({
        total,
        completed: runnerStatus === "queued" ? 0 : total,
        submitted: 0,
        needsInfo: 0,
        failed: 0,
        percent: runnerStatus === "queued" ? 0 : 100,
        status: runnerStatus,
        message: runId ? "CareerPilot is retrying this portal job." : data.runner?.message ?? "Retry prepared.",
        runId
      });
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <>
      <div className="mt-4 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 text-sm text-amber-950 shadow-sm backdrop-blur-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1d1d1f] text-white">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Sign-in handoff</p>
              <h3 className="mt-1 font-semibold text-ink">{label} needs you once</h3>
              <p className="mt-1 leading-6 text-slate-700">{reason}</p>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(true)} className="focus-ring glass-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold hover:brightness-105">
            Yes, help me sign in
          </button>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07100e]/55 px-4 backdrop-blur-sm">
          <section className="glass-panel w-full max-w-xl p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Permission needed</p>
                <h2 className="mt-2 text-2xl font-semibold text-ink">Open {label} sign-in?</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close handoff" className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/65 bg-white/70 text-slate-600 hover:bg-white">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-6 text-slate-700">
              <p>CareerPilot will open the official job portal in a new tab for {jobTitle} at {company}.</p>
              <p>Sign in there and finish any OTP, CAPTCHA, or account check the portal asks for. When you are done, come back here and retry this job.</p>
              <p className="rounded-2xl border border-white/65 bg-white/58 px-3 py-2 font-semibold text-ink">No coding needed. You only use the buttons below.</p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={openPortal} className="focus-ring glass-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold hover:brightness-105">
                Yes, open sign-in
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={retryAutomation}
                disabled={!started || retrying}
                className="focus-ring glass-secondary inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold hover:bg-white disabled:opacity-50"
              >
                {retrying ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                I signed in, retry
              </button>
            </div>

            {message ? <p className="mt-3 text-sm font-semibold text-[#0071e3]">{message}</p> : null}
          </section>
        </div>
      ) : null}
    </>
  );
}
