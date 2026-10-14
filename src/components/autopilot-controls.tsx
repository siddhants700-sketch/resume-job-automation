"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BriefcaseBusiness, CheckCircle2, CircleStop, Link2, Mail, MonitorPlay, ShieldCheck, Unlink } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { isActiveBatchProgress, publishBatchProgress, stopBatchRun, type BatchProgress, useBatchProgressState } from "@/components/batch-progress-tracker";
import type { AutopilotRules, ConnectedAccountProvider } from "@/lib/autopilot";

const AUTOPILOT_SETTINGS_COLLAPSED_KEY = "careerpilot.autopilotSettingsCollapsed";
type ExtensionStatus = "checking" | "installed" | "missing";
const terminalProgressStatuses = new Set(["complete", "failed", "check_failed", "skipped", "stopped", "cancelled", "canceled"]);

function postToCompanion(type: string, payload: Record<string, unknown> = {}) {
  window.postMessage({ source: "careerpilot-web", type, payload }, window.location.origin);
}

async function connectChromeCompanion() {
  const response = await fetch("/api/autopilot/companion/token", { method: "POST" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Could not connect CareerPilot Chrome companion.");
  const appUrl = window.location.origin;
  const token = typeof data.token === "string" ? data.token : "";
  if (!token) throw new Error("CareerPilot did not return a companion token.");
  postToCompanion("CAREERPILOT_CONNECT_COMPANION", { appUrl, token });
  return { appUrl, token };
}

async function startChromeCompanion(total?: number, runId?: string) {
  const { appUrl, token } = await connectChromeCompanion();
  window.setTimeout(() => postToCompanion("CAREERPILOT_START_BATCH", { appUrl, token, total, runId, limit: total }), 400);
}

const accountCards: {
  provider: ConnectedAccountProvider;
  label: string;
  description: string;
  signInUrl: string;
  icon: LucideIcon;
}[] = [
  {
    provider: "linkedin",
    label: "LinkedIn",
    description: "Connect through LinkedIn consent so CareerPilot can use the account in approved application batches.",
    signInUrl: "/autopilot/connect/linkedin",
    icon: BriefcaseBusiness
  },
  {
    provider: "google",
    label: "Google",
    description: "Connect through Google consent so CareerPilot can identify the email used for confirmations.",
    signInUrl: "/autopilot/connect/google",
    icon: Mail
  }
];

function GlassSwitch({
  name,
  label,
  description,
  defaultChecked
}: {
  name: string;
  label: string;
  description?: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="glass-pill flex cursor-pointer items-start gap-3 px-3 py-3 text-sm text-slate-700 transition hover:bg-white/82">
      <input name={name} type="checkbox" defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-2 glass-switch-track mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-white/70 bg-slate-300/70 p-0.5">
        <span className="glass-switch-knob h-5 w-5 rounded-full bg-white shadow-sm" />
      </span>
      <span>
        <span className="block font-semibold text-ink">{label}</span>
        {description ? <span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span> : null}
      </span>
    </label>
  );
}

export function AccountConnectionPanel({ rules }: { rules: AutopilotRules }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>("checking");

  const checkExtension = useCallback(() => {
    setExtensionStatus("checking");
    postToCompanion("CAREERPILOT_EXTENSION_PING");
    window.setTimeout(() => {
      setExtensionStatus((current) => (current === "checking" ? "missing" : current));
    }, 900);
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.source !== "careerpilot-extension") return;
      if (data.type === "CAREERPILOT_EXTENSION_READY") setExtensionStatus("installed");
      if (data.type === "CAREERPILOT_COMPANION_CONNECTED") {
        setExtensionStatus("installed");
        setMessage(data.payload?.ok === false ? "CareerPilot extension could not connect. Reload the page after installing it." : "Chrome companion connected.");
      }
      if (data.type === "CAREERPILOT_BATCH_STARTING") {
        setExtensionStatus("installed");
        setMessage(data.payload?.ok === false ? "Chrome companion could not start this batch." : "Chrome companion is working through the approved queue.");
      }
    }
    window.addEventListener("message", onMessage);
    checkExtension();
    return () => window.removeEventListener("message", onMessage);
  }, [checkExtension]);

  async function disconnect(provider: ConnectedAccountProvider) {
    const response = await fetch("/api/autopilot/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, action: "disconnect" })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? data.message : data.error ?? "Account update failed");
    router.refresh();
  }

  async function openCompanion() {
    if (extensionStatus !== "installed") {
      setMessage("Install the CareerPilot Chrome extension, reload this page, then press Start companion.");
      return;
    }
    setMessage("Connecting Chrome companion...");
    await connectChromeCompanion().catch((error) => setMessage(error instanceof Error ? error.message : "Chrome companion could not connect."));
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1d1d1f] text-white">
          <Link2 aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Connection setup</p>
          <h2 className="mt-1 text-xl font-semibold text-ink">Connect your accounts</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review exactly what CareerPilot will access, then sign in through the provider consent screen. CareerPilot never asks for your provider password.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3">
        <article className="rounded-lg border border-line bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-field text-[#0071e3]">
                <MonitorPlay aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-ink">Chrome extension</h3>
                  {extensionStatus === "installed" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                      Installed
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  Runs from Chrome, connects to this site, opens approved LinkedIn Easy Apply jobs, and sends live progress back to CareerPilot.
                </p>
                {extensionStatus === "missing" ? (
                  <p className="mt-2 text-xs leading-5 text-slate-600">
                    Install the Chrome extension from the setup screen or download it from <a href="/downloads/careerpilot-browser-companion.zip" className="font-semibold text-[#0071e3] underline">CareerPilot companion zip</a>, then reload this page.
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={openCompanion}
              disabled={extensionStatus !== "installed"}
              className="focus-ring glass-primary inline-flex w-full items-center justify-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <MonitorPlay aria-hidden="true" className="h-4 w-4" />
              Start companion
            </button>
          </div>
        </article>
        {accountCards.map((card) => {
          const account = rules.connectedAccounts?.[card.provider];
          const connected = account?.status === "connected";
          const Icon = card.icon;
          return (
            <article key={card.provider} className="rounded-lg border border-line bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-field text-[#0071e3]">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink">{card.label}</h3>
                      {connected ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                          Connected
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm leading-5 text-slate-600">{card.description}</p>
                    {connected ? <p className="mt-1 text-xs text-slate-500">Linked {new Date(account.connectedAt).toLocaleDateString()}</p> : null}
                    {connected && account.email ? <p className="mt-1 text-xs text-slate-500">{account.email}</p> : null}
                  </div>
                </div>
                {connected ? (
                  <button
                    type="button"
                    onClick={() => disconnect(card.provider)}
                    className="focus-ring glass-secondary inline-flex w-full items-center justify-center gap-2 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-white sm:w-auto"
                  >
                    <Unlink aria-hidden="true" className="h-4 w-4" />
                    Disconnect
                  </button>
                ) : (
                  <div className="grid gap-2 sm:min-w-44">
                    <Link
                      href={card.signInUrl}
                      className="focus-ring glass-primary inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105"
                    >
                      <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                      Connect
                    </Link>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {message ? <p className="mt-4 text-sm text-slate-600">{message}</p> : null}
    </section>
  );
}

export function AutopilotSettingsForm({ rules }: { rules: AutopilotRules }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const enabledTypes = [
    rules.allowEasyApply && "LinkedIn Easy Apply",
    rules.allowGreenhouseLever && "Greenhouse / Lever",
    rules.allowCompanyPortals && "Company career pages",
    rules.allowWorkday && "Workday"
  ].filter(Boolean);
  const [noTypesSelected, setNoTypesSelected] = useState(enabledTypes.length === 0);

  useEffect(() => {
    if (window.localStorage.getItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY) === "false") setCollapsed(false);
  }, []);

  function openSettingsForm() {
    window.localStorage.setItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY, "false");
    setCollapsed(false);
  }

  function collapseSettingsForm() {
    window.localStorage.setItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY, "true");
    setCollapsed(true);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    try {
    const form = new FormData(event.currentTarget);
    const payload = {
      maxJobsPerRun: Number(form.get("maxJobsPerRun")),
      allowEasyApply: form.get("allowEasyApply") === "on",
      allowCompanyPortals: form.get("allowCompanyPortals") === "on",
      allowGreenhouseLever: form.get("allowGreenhouseLever") === "on",
      allowWorkday: form.get("allowWorkday") === "on"
    };
    const response = await fetch("/api/autopilot/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Autopilot rules saved" : data.error ?? "Save failed");
    if (response.ok) collapseSettingsForm();
    router.refresh();
    } catch { setMessage("Could not save settings. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  if (collapsed) {
    return (
      <section
        tabIndex={0}
        className="rounded-xl border border-line bg-white p-5"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Batch preferences</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">{enabledTypes.length ? "Batch settings saved" : "All application types are off"}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{enabledTypes.length ? `Up to ${rules.maxJobsPerRun} jobs per batch · ${enabledTypes.join(" · ")}` : "No new applications can start. Enable at least one job type to resume."}</p>
        <button type="button" onClick={openSettingsForm} className="focus-ring glass-secondary mt-3 px-3 py-2">Edit settings</button>
      </section>
    );
  }

  return (
    <form onSubmit={save} onChange={(event) => {
      const form = new FormData(event.currentTarget);
      setNoTypesSelected(!["allowEasyApply", "allowGreenhouseLever", "allowCompanyPortals", "allowWorkday"].some((name) => form.get(name) === "on"));
    }} className="rounded-xl border border-line bg-white p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Batch preferences</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Batch limits</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Choose the maximum number of jobs and the application types to include. These settings are checked when a batch starts and when Chrome picks up jobs.</p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Max jobs per batch</span>
          <input required name="maxJobsPerRun" type="number" min="1" max="50" defaultValue={rules.maxJobsPerRun} className="focus-ring glass-field mt-1 w-full px-3 py-2 text-ink" />
        </label>
        <div className="grid gap-2 rounded-lg border border-line bg-slate-50 p-3">
          <p className="text-sm font-semibold text-slate-700">Job types to include</p>
          {[
            ["allowEasyApply", "LinkedIn Easy Apply", rules.allowEasyApply],
            ["allowGreenhouseLever", "Greenhouse / Lever forms", rules.allowGreenhouseLever],
            ["allowCompanyPortals", "Other company career pages", rules.allowCompanyPortals],
            ["allowWorkday", "Workday forms", rules.allowWorkday]
          ].map(([name, label, checked]) => (
            <GlassSwitch key={String(name)} name={String(name)} label={String(label)} defaultChecked={Boolean(checked)} />
          ))}
        </div>
        <p className="text-sm leading-6 text-slate-600 md:col-span-2">Filters use the application type identified for each job. Keep Chrome open and your computer awake during a run. Missing answers, login, OTP, CAPTCHA, and consent steps pause the affected application; those pauses cannot be disabled.</p>
      </div>

      {noTypesSelected ? <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">All job types are off. Saving will prevent new applications from starting. To stop a batch already in progress, use Stop batch.</p> : null}
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button disabled={saving} className="focus-ring glass-primary px-4 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-50">{saving ? "Saving…" : "Save settings"}</button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}

export function AutopilotAuthorizeForm({
  defaultAuthorization,
  attemptableJobs,
  needsSetupJobs,
  connectedAccountCount
}: {
  defaultAuthorization?: string;
  attemptableJobs: number;
  needsSetupJobs: number;
  connectedAccountCount: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("");
  const [approved, setApproved] = useState(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [stopping, setStopping] = useState(false);
  const globalProgress = useBatchProgressState();
  const visibleProgress =
    progress?.runId && globalProgress?.runId === progress.runId && (terminalProgressStatuses.has(globalProgress.status) || new Date(globalProgress.updatedAt ?? 0).getTime() >= new Date(progress.updatedAt ?? 0).getTime())
      ? globalProgress
      : progress ?? globalProgress;
  const batchRunning = isActiveBatchProgress(visibleProgress);
  const authorization =
    defaultAuthorization?.trim() ||
    `I approve CareerPilot to attempt this batch of ${attemptableJobs} eligible job application${attemptableJobs === 1 ? "" : "s"} using my connected accounts, saved resume, profile, and reusable answers. CareerPilot may create employer career-site accounts with my email, generated portal password, and saved identity details, and may accept the career site's required privacy notice for account creation. CareerPilot should ask AI to answer application questions first, use saved fallback only when AI cannot answer, record issues in the dashboard, send email only for successful submissions, and pause for OTP, CAPTCHA, identity verification, legal consent that requires fresh approval, or missing identity/contact information.`;
  const disabledReason = batchRunning ? "A batch is already running." : attemptableJobs === 0 ? "No eligible jobs in this batch. Check your selected jobs, enable their job types in Batch preferences, and resolve any setup issues." : !approved ? "Check the approval box to start." : "";
  const selectedJobIds = (searchParams.get("jobIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  function updateProgress(nextProgress: BatchProgress | null) {
    setProgress(nextProgress);
    publishBatchProgress(nextProgress);
  }

  async function authorize(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (batchRunning) {
      setMessage("A batch is already running. Wait for it to finish before starting another one.");
      return;
    }
    updateProgress(null);
    publishBatchProgress({
      total: attemptableJobs,
      completed: 0,
      submitted: 0,
      needsInfo: 0,
      failed: 0,
      percent: 2,
      status: "starting",
      message: "CareerPilot is preparing the approved batch."
    });
    setMessage("Starting batch...");
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization, runnerMode: "local_companion", jobIds: selectedJobIds.length ? selectedJobIds : undefined })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? data.message : data.error ?? "Authorization failed");
    if (!response.ok) {
      publishBatchProgress(null);
      return;
    }
    if (response.ok) {
      const total = Number(data.attemptableJobs ?? attemptableJobs);
      const runId = typeof data.runner?.runId === "string" ? data.runner.runId : undefined;
      const runnerStatus = typeof data.runner?.status === "string" ? data.runner.status : "prepared";
      const waitingForCompanion = runnerStatus === "skipped";
      updateProgress({
        total,
        completed: runnerStatus === "queued" || waitingForCompanion ? 0 : total,
        submitted: 0,
        needsInfo: 0,
        failed: 0,
        percent: runnerStatus === "queued" ? 0 : waitingForCompanion ? 10 : 100,
        status: waitingForCompanion ? "waiting_for_companion" : runnerStatus,
        message: waitingForCompanion ? "Batch approved. Starting the Chrome companion on this computer." : runId ? "Batch sent to automation runner." : data.runner?.message ?? "Batch approved. Starting the Chrome companion.",
        runId
      });
      if (waitingForCompanion) {
        setMessage("Batch approved. Starting the CareerPilot Chrome companion...");
        void startChromeCompanion(total, runId).catch((error) => {
          setMessage(error instanceof Error ? error.message : "Install or reload the CareerPilot Chrome extension, then open Accounts & Chrome setup.");
          publishBatchProgress({
            total,
            completed: 0,
            submitted: 0,
            needsInfo: 0,
            failed: 0,
            percent: 0,
            status: "check_failed",
            message: "CareerPilot could not start the Chrome companion.",
            runId
          });
        });
      }
    }
    router.refresh();
  }

  async function stopCurrentBatch() {
    if (!visibleProgress) return;
    setStopping(true);
    await stopBatchRun(visibleProgress);
    setStopping(false);
    setMessage("Batch stopped. Jobs that had not started remain in the queue.");
    router.refresh();
  }

  return (
    <form id="approve-batch" onSubmit={authorize} className="rounded-xl border border-line bg-white scroll-mt-40 p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Run applications</p>
      <h2 className="mt-2 text-xl font-semibold text-ink">Start your batch</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Keep Chrome open and your computer awake. Applications pause when a site needs your input.
      </p>
      <details className="mt-3 text-sm text-slate-600"><summary className="focus-ring cursor-pointer">How approval works</summary><p className="mt-2 leading-6">One approval covers eligible jobs in this batch. This runs on your computer, not in the cloud. Login, OTP, CAPTCHA, missing identity details, and legal consent requiring fresh approval pause the affected application.</p></details>
      <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
        <p><span className="font-semibold text-ink">{connectedAccountCount}</span> connected account{connectedAccountCount === 1 ? "" : "s"}.</p>
        <p><span className="font-semibold text-ink">{attemptableJobs}</span> job{attemptableJobs === 1 ? "" : "s"} eligible for this batch.</p>
        {selectedJobIds.length ? (
          <p className="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 font-semibold text-emerald-900">
            This run is limited to {selectedJobIds.length} job{selectedJobIds.length === 1 ? "" : "s"} selected on the Selected Jobs page.
          </p>
        ) : null}
        {needsSetupJobs ? <p><span className="font-semibold text-ink">{needsSetupJobs}</span> job{needsSetupJobs === 1 ? "" : "s"} need profile details before CareerPilot can include them.</p> : null}
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} className="mt-1 h-4 w-4 rounded border-line text-brand" />
          <span>I approve CareerPilot to attempt this batch using my connected accounts and saved profile, and to pause when my input is needed.</span>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button disabled={batchRunning || !approved || attemptableJobs === 0} title={disabledReason} className="focus-ring glass-primary px-4 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-50">
          {batchRunning ? "Batch running" : "Start applications"}
        </button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
      {disabledReason ? <p className="mt-2 text-sm text-slate-500">{disabledReason}</p> : null}
      {visibleProgress ? (
        <div className="mt-4 rounded-lg border border-line bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="font-semibold text-ink">{visibleProgress.percent}% complete</p>
            <p className="text-slate-600">
              {visibleProgress.completed}/{visibleProgress.total} checked · {visibleProgress.submitted} applied · {visibleProgress.needsInfo} need input · {visibleProgress.failed} unable
            </p>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200/80">
            <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${visibleProgress.percent}%` }} />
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
    </form>
  );
}
