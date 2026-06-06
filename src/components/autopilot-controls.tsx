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

async function startChromeCompanion(total?: number, runId?: string) {
  const response = await fetch("/api/autopilot/companion/token", { method: "POST" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Could not connect CareerPilot Chrome companion.");
  const appUrl = window.location.origin;
  const token = typeof data.token === "string" ? data.token : "";
  if (!token) throw new Error("CareerPilot did not return a companion token.");
  postToCompanion("CAREERPILOT_CONNECT_COMPANION", { appUrl, token });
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
      <span className="glass-switch-track mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-white/70 bg-slate-300/70 p-0.5">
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
    setMessage("Starting Chrome companion...");
    await startChromeCompanion().catch((error) => setMessage(error instanceof Error ? error.message : "Chrome companion could not start."));
  }

  return (
    <section className="glass-panel p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white">
          <Link2 aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 1</p>
          <h2 className="mt-1 text-xl font-semibold text-ink">Connect your accounts</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review exactly what CareerPilot will access, then sign in through the provider consent screen. CareerPilot never asks for your provider password.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3">
        <article className="rounded-2xl border border-white/65 bg-white/62 p-4 shadow-sm backdrop-blur-xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-field text-[#2f7669]">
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
                    Install the Chrome extension from the setup screen or download it from <a href="/downloads/careerpilot-browser-companion.zip" className="font-semibold text-[#2f7669] underline">CareerPilot companion zip</a>, then reload this page.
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
            <article key={card.provider} className="rounded-2xl border border-white/65 bg-white/62 p-4 shadow-sm backdrop-blur-xl">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-field text-[#2f7669]">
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
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY) === "true") setCollapsed(true);
  }, []);

  function openSettingsForm() {
    window.localStorage.removeItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY);
    setCollapsed(false);
  }

  function collapseSettingsForm() {
    window.localStorage.setItem(AUTOPILOT_SETTINGS_COLLAPSED_KEY, "true");
    setCollapsed(true);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      enabled: form.get("enabled") === "on",
      maxJobsPerRun: Number(form.get("maxJobsPerRun")),
      minAtsScore: 0,
      allowEasyApply: form.get("allowEasyApply") === "on",
      allowCompanyPortals: form.get("allowCompanyPortals") === "on",
      allowGreenhouseLever: form.get("allowGreenhouseLever") === "on",
      allowWorkday: form.get("allowWorkday") === "on",
      wakeForUnknownQuestions: form.get("wakeForUnknownQuestions") === "on",
      wakeForLegalAttestations: form.get("wakeForLegalAttestations") === "on",
      wakeForLoginOrCaptcha: form.get("wakeForLoginOrCaptcha") === "on",
      useFallbackForNonSensitiveUnknowns: form.get("useFallbackForNonSensitiveUnknowns") === "on",
      nonSensitiveFallbackValue: String(form.get("nonSensitiveFallbackValue") ?? "*"),
      linkedInAccessConfirmed: rules.linkedInAccessConfirmed,
      workdayApprovalConfirmed: true,
      requirePerJobPermissionForOtherPortals: false,
      localBrowserPort: rules.localBrowserPort,
      batchAuthorizationText: String(form.get("batchAuthorizationText") ?? "")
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
  }

  if (collapsed) {
    return (
      <section
        tabIndex={0}
        onMouseEnter={openSettingsForm}
        onFocus={openSettingsForm}
        className="glass-panel p-5"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 2 saved</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Automation settings are ready</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Hover here to edit the limits again.</p>
      </section>
    );
  }

  return (
    <form onSubmit={save} className="glass-panel p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 2</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Choose what CareerPilot can do</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Set simple limits once. CareerPilot can work through the approved batch, fill best-guess answers when safe, and email you what it used.</p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <GlassSwitch name="enabled" defaultChecked={rules.enabled} label="Turn on overnight batch mode" description="Allows approved batches to run through the external runner." />
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Max jobs per overnight run</span>
          <input name="maxJobsPerRun" type="number" min="1" max="50" defaultValue={rules.maxJobsPerRun} className="focus-ring glass-field mt-1 w-full px-3 py-2 text-ink" />
        </label>
        <div className="grid gap-2 rounded-2xl border border-white/65 bg-white/50 p-3 backdrop-blur-xl">
          <p className="text-sm font-semibold text-slate-700">Where to apply</p>
          {[
            ["allowEasyApply", "LinkedIn jobs", rules.allowEasyApply],
            ["allowGreenhouseLever", "Greenhouse / Lever forms", rules.allowGreenhouseLever],
            ["allowCompanyPortals", "Company career pages", rules.allowCompanyPortals],
            ["allowWorkday", "Workday forms", rules.allowWorkday]
          ].map(([name, label, checked]) => (
            <GlassSwitch key={String(name)} name={String(name)} label={String(label)} defaultChecked={Boolean(checked)} />
          ))}
        </div>
        <div className="grid gap-2 rounded-2xl border border-white/65 bg-white/50 p-3 backdrop-blur-xl md:col-span-2">
          <p className="text-sm font-semibold text-slate-700">Wake me only for</p>
          {[
            ["wakeForUnknownQuestions", "A question not covered by saved answers", rules.wakeForUnknownQuestions],
            ["wakeForLegalAttestations", "Legal/EEO/disability/veteran attestations that need fresh consent", rules.wakeForLegalAttestations],
            ["wakeForLoginOrCaptcha", "Login, OTP, CAPTCHA, or blocked portal session", rules.wakeForLoginOrCaptcha]
          ].map(([name, label, checked]) => (
            <GlassSwitch key={String(name)} name={String(name)} label={String(label)} defaultChecked={Boolean(checked)} />
          ))}
        </div>
        <div className="grid gap-3 rounded-2xl border border-white/65 bg-white/50 p-3 backdrop-blur-xl md:col-span-2">
          <GlassSwitch
            name="useFallbackForNonSensitiveUnknowns"
            defaultChecked={rules.useFallbackForNonSensitiveUnknowns}
            label="Fill safe best-guess answers"
            description="CareerPilot can answer missing non-sensitive fields and email what it used. Sponsorship, work authorization, name, email, and phone still stop the run."
          />
          <label className="block max-w-xs">
            <span className="text-sm font-semibold text-slate-700">Fallback value</span>
            <input name="nonSensitiveFallbackValue" defaultValue={rules.nonSensitiveFallbackValue || "*"} maxLength={12} className="focus-ring glass-field mt-1 w-full px-3 py-2 text-ink" />
          </label>
        </div>
        <label className="block md:col-span-2">
          <span className="text-sm font-semibold text-slate-700">Reusable batch authorization text</span>
          <textarea name="batchAuthorizationText" rows={3} defaultValue={rules.batchAuthorizationText ?? ""} placeholder="I authorize CareerPilot to attempt eligible applications using my saved resume, profile, and reusable answers, and to stop on unknown/legal/login/CAPTCHA issues." className="focus-ring glass-field mt-1 w-full px-3 py-2 text-ink" />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button className="focus-ring glass-primary px-4 py-2.5 text-sm font-semibold hover:brightness-105">Save settings</button>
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
    `I approve CareerPilot to attempt this batch of ${attemptableJobs} eligible job application${attemptableJobs === 1 ? "" : "s"} using my connected accounts, saved resume, profile, and reusable answers. CareerPilot should fill best-guess non-sensitive answers when needed, record issues in the dashboard, send email only for successful submissions, and pause for login, OTP, CAPTCHA, legal attestations, or sensitive missing information.`;
  const disabledReason = batchRunning ? "A batch is already running." : attemptableJobs === 0 ? "Select jobs first, then come back to approve the batch." : !approved ? "Check the approval box to start." : "";
  const selectedJobIds = (searchParams.get("jobIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  function updateProgress(nextProgress: BatchProgress | null) {
    setProgress(nextProgress);
    publishBatchProgress(nextProgress);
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
      const firstResult = results.find((item: { message?: unknown }) => typeof item.message === "string") as { message?: string } | undefined;
      const status = typeof data.status === "string" ? data.status : "running";
      const finalMessage =
        status === "complete" && firstResult?.message
          ? firstResult.message
          : status === "complete" && needsInfo
            ? `${needsInfo} job${needsInfo === 1 ? "" : "s"} need input. Open the dashboard to see what stopped.`
            : status === "complete" && failed
              ? `${failed} job${failed === 1 ? "" : "s"} could not be completed. Open the dashboard for the reason.`
              : status === "complete" && submitted
                ? `${submitted} job${submitted === 1 ? "" : "s"} applied successfully.`
                : undefined;
      updateProgress({
        total,
        completed,
        submitted,
        needsInfo,
        failed,
        percent,
        status,
        message: finalMessage ?? (status === "complete" ? "Batch finished." : "CareerPilot is working through the queue."),
        runId
      });

      if (terminalProgressStatuses.has(data.status)) {
        router.refresh();
        return;
      }
    }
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
      if (runId) void pollRun(runId, total);
      if (waitingForCompanion) {
        setMessage("Batch approved. Starting the CareerPilot Chrome companion...");
        void startChromeCompanion(total, runId).catch((error) => {
          setMessage(error instanceof Error ? error.message : "Install or reload the CareerPilot Chrome extension, then start the companion from Step 1.");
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
    setMessage("Batch stopped. CareerPilot will not start another job from this run.");
    router.refresh();
  }

  return (
    <form id="approve-batch" onSubmit={authorize} className="glass-panel scroll-mt-40 p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 3</p>
      <h2 className="mt-2 text-xl font-semibold text-ink">Approve the batch</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        One approval covers the eligible jobs in this run. CareerPilot pauses instead of guessing when a site asks for login, OTP, CAPTCHA, legal consent, or missing sensitive details.
      </p>
      <div className="mt-4 grid gap-3 rounded-2xl border border-white/65 bg-white/52 p-4 text-sm text-slate-700 backdrop-blur-xl">
        <p><span className="font-semibold text-ink">{connectedAccountCount}</span> connected account{connectedAccountCount === 1 ? "" : "s"}.</p>
        <p><span className="font-semibold text-ink">{attemptableJobs}</span> job{attemptableJobs === 1 ? "" : "s"} ready or attemptable.</p>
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
          {batchRunning ? "Batch running" : "Approve & Start"}
        </button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
      {disabledReason ? <p className="mt-2 text-sm text-slate-500">{disabledReason}</p> : null}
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
    </form>
  );
}
