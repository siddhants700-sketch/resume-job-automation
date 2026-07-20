"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CircleStop, X } from "lucide-react";

export type BatchProgress = {
  total: number;
  completed: number;
  submitted: number;
  needsInfo: number;
  failed: number;
  percent: number;
  status: string;
  message: string;
  runId?: string;
  updatedAt?: string;
};

const STORAGE_KEY = "careerpilot.activeBatchRun";
const EVENT_NAME = "careerpilot:batch-progress";
const terminalStatuses = new Set(["complete", "failed", "check_failed", "skipped", "stopped", "cancelled", "canceled"]);

function isBrowser() {
  return typeof window !== "undefined";
}

function normalizeProgress(progress: BatchProgress): BatchProgress {
  return {
    ...progress,
    total: Number.isFinite(progress.total) ? progress.total : 0,
    completed: Number.isFinite(progress.completed) ? progress.completed : 0,
    submitted: Number.isFinite(progress.submitted) ? progress.submitted : 0,
    needsInfo: Number.isFinite(progress.needsInfo) ? progress.needsInfo : 0,
    failed: Number.isFinite(progress.failed) ? progress.failed : 0,
    percent: Number.isFinite(progress.percent) ? Math.max(0, Math.min(100, progress.percent)) : 0,
    updatedAt: progress.updatedAt ?? new Date().toISOString()
  };
}

export function readStoredBatchProgress() {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BatchProgress) : null;
  } catch {
    return null;
  }
}

export function isActiveBatchProgress(progress: BatchProgress | null) {
  return Boolean(progress && !terminalStatuses.has(progress.status));
}

export function useBatchProgressState() {
  const [progress, setProgress] = useState<BatchProgress | null>(null);

  useEffect(() => {
    setProgress(readStoredBatchProgress());
    function handleEvent(event: Event) {
      setProgress((event as CustomEvent<BatchProgress | null>).detail ?? null);
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setProgress(readStoredBatchProgress());
    }
    window.addEventListener(EVENT_NAME, handleEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handleEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  return progress;
}

export function publishBatchProgress(progress: BatchProgress | null) {
  if (!isBrowser()) return;
  if (!progress) {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: null }));
    return;
  }

  const normalized = normalizeProgress(progress);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: normalized }));
}

function postToCompanion(type: string, payload: Record<string, unknown> = {}) {
  if (!isBrowser()) return;
  window.postMessage({ source: "careerpilot-web", type, payload }, window.location.origin);
}

function postToCompanionAndWait(type: string, responseType: string, payload: Record<string, unknown> = {}, timeoutMs = 2500) {
  if (!isBrowser()) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      window.clearTimeout(timeoutId);
      resolve(value);
    };
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.source !== "careerpilot-extension" || data.type !== responseType) return;
      finish(Boolean(data.payload?.ok));
    };
    const timeoutId = window.setTimeout(() => finish(false), timeoutMs);
    window.addEventListener("message", handleMessage);
    postToCompanion(type, payload);
  });
}

export async function stopBatchRun(progress: BatchProgress | null | undefined) {
  if (!progress) return;
  const runId = progress.runId;
  publishBatchProgress({
    ...progress,
    status: "stopping",
    message: "Stopping the active job and the remaining queue..."
  });
  const [companionStopped, serverResponse] = await Promise.all([
    postToCompanionAndWait("CAREERPILOT_STOP_BATCH", "CAREERPILOT_BATCH_STOPPED", { runId }),
    runId ? fetch(`/api/autopilot/runs/${encodeURIComponent(runId)}/stop`, { method: "POST" }).catch(() => null) : Promise.resolve(null)
  ]);
  const serverStopped = Boolean(serverResponse?.ok);
  const localCompanionRun = Boolean(runId && (runId.startsWith("companion-") || runId.startsWith("chrome-")));
  publishBatchProgress({
    ...progress,
    status: "stopped",
    message: companionStopped || (serverStopped && !localCompanionRun)
      ? "Batch stopped. Jobs that had not started remain in the queue."
      : serverStopped
        ? "The queue is stopped on CareerPilot. Reload the latest CareerPilot companion before starting another batch if Chrome is still working."
        : "Stop was saved in this browser. Reload the latest CareerPilot companion before starting another batch if Chrome is still working."
  });
}

export function removeJobFromCompanionQueue(jobId: string) {
  return postToCompanionAndWait("CAREERPILOT_REMOVE_JOB", "CAREERPILOT_JOB_REMOVED", { jobId });
}

function progressFromRun(data: { status?: unknown; results?: unknown; total?: unknown; message?: unknown }, runId: string, fallbackTotal: number): BatchProgress {
  const results = Array.isArray(data.results) ? data.results : [];
  const completed = results.length;
  const submitted = results.filter((item) => typeof item === "object" && item && (item as { status?: string }).status === "submitted").length;
  const needsInfo = results.filter((item) => typeof item === "object" && item && (item as { status?: string }).status === "needs_user_info").length;
  const failed = results.filter((item) => typeof item === "object" && item && (item as { status?: string }).status === "failed").length;
  const totalFromResponse = typeof data.total === "number" && Number.isFinite(data.total) ? data.total : 0;
  const total = totalFromResponse || fallbackTotal || completed;
  const status = typeof data.status === "string" ? data.status : "running";
  const firstResult = results.find((item) => typeof item === "object" && item && typeof (item as { message?: unknown }).message === "string") as { message?: string; status?: string } | undefined;
  const finalMessage =
    status === "stopped"
      ? "Batch stopped. CareerPilot will not start another job from this run."
      : status === "complete" && firstResult?.message
      ? firstResult.message
      : status === "complete" && needsInfo
        ? `${needsInfo} job${needsInfo === 1 ? "" : "s"} need input. Open the dashboard to see what stopped.`
        : status === "complete" && failed
          ? `${failed} job${failed === 1 ? "" : "s"} could not be completed. Open the dashboard for the reason.`
          : status === "complete" && submitted
            ? `${submitted} job${submitted === 1 ? "" : "s"} applied successfully.`
            : undefined;
  return {
    total,
    completed,
    submitted,
    needsInfo,
    failed,
    percent: total ? Math.min(100, Math.round((completed / total) * 100)) : 0,
    status,
    message: finalMessage ?? (typeof data.message === "string" ? data.message : status === "complete" ? "Batch finished." : "CareerPilot is working through the selected jobs."),
    runId
  };
}

export function BatchProgressTracker() {
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [stopping, setStopping] = useState(false);
  const progressRef = useRef<BatchProgress | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setProgress(readStoredBatchProgress());
    function handleEvent(event: Event) {
      setProgress((event as CustomEvent<BatchProgress | null>).detail ?? null);
    }
    function handleCompanionMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.source !== "careerpilot-extension" || data.type !== "CAREERPILOT_BATCH_PROGRESS") return;
      const progress = data.payload?.progress;
      if (progress && typeof progress === "object") publishBatchProgress(progress as BatchProgress);
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setProgress(readStoredBatchProgress());
    }
    window.addEventListener(EVENT_NAME, handleEvent);
    window.addEventListener("message", handleCompanionMessage);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handleEvent);
      window.removeEventListener("message", handleCompanionMessage);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const activeRunId = progress?.runId && !terminalStatuses.has(progress.status) ? progress.runId : "";

  useEffect(() => {
    const runId = activeRunId;
    if (!runId) return;
    let cancelled = false;

    async function poll() {
      const current = progressRef.current;
      if (!current || current.runId !== runId || terminalStatuses.has(current.status)) return;
      const response = await fetch(`/api/autopilot/runs/${encodeURIComponent(runId)}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (cancelled) return;
      if (!response.ok) {
        publishBatchProgress({
          ...current,
          status: "check_failed",
          message: typeof data.error === "string" ? data.error : "Could not read run progress."
        });
        return;
      }
      publishBatchProgress(progressFromRun(data, runId, current.total));
    }

    void poll();
    const interval = window.setInterval(() => void poll(), runId.startsWith("companion-") ? 6000 : 4000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeRunId]);

  if (!progress || pathname === "/autopilot" || pathname === "/jobs/selected") return null;

  const active = isActiveBatchProgress(progress);

  return (
    <aside className="fixed bottom-28 left-1/2 z-[70] max-h-[min(72vh,460px)] w-[calc(100vw-1.5rem)] max-w-[420px] -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/70 bg-white/92 p-4 text-sm shadow-2xl shadow-emerald-950/15 backdrop-blur-2xl sm:bottom-4 sm:left-4 sm:translate-x-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Batch tracker</p>
          <p className="mt-1 font-semibold text-ink">{progress.percent}% complete</p>
        </div>
        <button
          type="button"
          onClick={() => publishBatchProgress(null)}
          aria-label="Close batch tracker"
          className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-slate-600 hover:bg-field"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200/80">
        <div className="h-full rounded-full bg-[linear-gradient(90deg,#0071e3,#8fd7c2)] transition-all" style={{ width: `${progress.percent}%` }} />
      </div>
      <p className="mt-3 text-slate-600">
        {progress.completed}/{progress.total} checked · {progress.submitted} applied · {progress.needsInfo} need input · {progress.failed} unable
      </p>
      <p className="mt-1 break-words text-slate-600">{progress.message}</p>
      {active ? (
        <button
          type="button"
          disabled={stopping}
          onClick={async () => {
            setStopping(true);
            await stopBatchRun(progress);
            setStopping(false);
          }}
          className="focus-ring mt-3 inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
        >
          <CircleStop aria-hidden="true" className="h-4 w-4" />
          {stopping ? "Stopping..." : "Stop batch"}
        </button>
      ) : null}
      {progress.runId ? <p className="mt-2 truncate text-xs text-slate-500">Run ID: {progress.runId}</p> : null}
    </aside>
  );
}
