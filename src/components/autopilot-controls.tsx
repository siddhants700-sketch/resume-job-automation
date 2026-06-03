"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, ShieldCheck, Terminal } from "lucide-react";
import type { AutopilotRules } from "@/lib/autopilot";

function chromeCommand(port: number) {
  return `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=${port} --user-data-dir="$HOME/.careerpilot-browser"`;
}

export function BrowserSessionPanel({ rules }: { rules: AutopilotRules }) {
  const [copied, setCopied] = useState(false);
  const command = chromeCommand(rules.localBrowserPort);

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white">
          <ShieldCheck aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Provider access</p>
          <h2 className="mt-1 text-xl font-semibold text-ink">Use a logged-in browser, not saved passwords</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Open Chrome with remote debugging, log into LinkedIn or Indeed yourself, then let the runner use that browser session for approved jobs.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-md border border-line bg-[#101716] p-3 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/60">
          <Terminal aria-hidden="true" className="h-4 w-4" />
          Mac Chrome command
        </div>
        <code className="mt-2 block overflow-x-auto whitespace-pre-wrap break-words text-xs leading-5 text-emerald-100">{command}</code>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={copyCommand} className="focus-ring inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
          <Copy aria-hidden="true" className="h-4 w-4" />
          {copied ? "Copied" : "Copy command"}
        </button>
        <p className="text-sm text-slate-600">After Chrome opens, log into LinkedIn/Indeed in that window, then check the access box below and save.</p>
      </div>
    </section>
  );
}

export function AutopilotSettingsForm({ rules }: { rules: AutopilotRules }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      enabled: form.get("enabled") === "on",
      maxJobsPerRun: Number(form.get("maxJobsPerRun")),
      minAtsScore: Number(form.get("minAtsScore")),
      allowEasyApply: form.get("allowEasyApply") === "on",
      allowCompanyPortals: form.get("allowCompanyPortals") === "on",
      allowGreenhouseLever: form.get("allowGreenhouseLever") === "on",
      allowWorkday: form.get("allowWorkday") === "on",
      wakeForUnknownQuestions: form.get("wakeForUnknownQuestions") === "on",
      wakeForLegalAttestations: form.get("wakeForLegalAttestations") === "on",
      wakeForLoginOrCaptcha: form.get("wakeForLoginOrCaptcha") === "on",
      useFallbackForNonSensitiveUnknowns: form.get("useFallbackForNonSensitiveUnknowns") === "on",
      nonSensitiveFallbackValue: String(form.get("nonSensitiveFallbackValue") ?? "*"),
      linkedInAccessConfirmed: form.get("linkedInAccessConfirmed") === "on",
      workdayApprovalConfirmed: form.get("workdayApprovalConfirmed") === "on",
      requirePerJobPermissionForOtherPortals: form.get("requirePerJobPermissionForOtherPortals") === "on",
      localBrowserPort: Number(form.get("localBrowserPort") || 9222),
      batchAuthorizationText: String(form.get("batchAuthorizationText") ?? "")
    };
    const response = await fetch("/api/autopilot/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Autopilot rules saved" : data.error ?? "Save failed");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Low-intervention rules</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Sleep Mode</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Use these rules to decide what a connected browser runner can attempt without waking the user.</p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="flex items-center gap-2 rounded-md border border-line bg-field px-3 py-2 text-sm font-semibold text-slate-700">
          <input name="enabled" type="checkbox" defaultChecked={rules.enabled} className="h-4 w-4 rounded border-line text-brand" />
          Enable Autopilot runner planning
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Max jobs per overnight run</span>
          <input name="maxJobsPerRun" type="number" min="1" max="50" defaultValue={rules.maxJobsPerRun} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Minimum ATS score</span>
          <input name="minAtsScore" type="number" min="0" max="100" defaultValue={rules.minAtsScore} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
        </label>
        <div className="grid gap-2 rounded-md border border-line bg-field p-3">
          <p className="text-sm font-semibold text-slate-700">Allowed portals</p>
          {[
            ["allowEasyApply", "LinkedIn/Indeed easy apply", rules.allowEasyApply],
            ["allowGreenhouseLever", "Greenhouse / Lever", rules.allowGreenhouseLever],
            ["allowCompanyPortals", "Company portals", rules.allowCompanyPortals],
            ["allowWorkday", "Workday", rules.allowWorkday]
          ].map(([name, label, checked]) => (
            <label key={String(name)} className="flex items-center gap-2 text-sm text-slate-700">
              <input name={String(name)} type="checkbox" defaultChecked={Boolean(checked)} className="h-4 w-4 rounded border-line text-brand" />
              {label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 rounded-md border border-line bg-field p-3 md:col-span-2">
          <p className="text-sm font-semibold text-slate-700">LinkedIn/Indeed browser session</p>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input name="linkedInAccessConfirmed" type="checkbox" defaultChecked={rules.linkedInAccessConfirmed} className="mt-1 h-4 w-4 rounded border-line text-brand" />
            <span>I logged into LinkedIn/Indeed in the connected Chrome session. Do not store or reuse my LinkedIn password.</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input name="workdayApprovalConfirmed" type="checkbox" defaultChecked={rules.workdayApprovalConfirmed} className="mt-1 h-4 w-4 rounded border-line text-brand" />
            <span>Workday approval is confirmed for this deployment. Still pause for login, OTP, CAPTCHA, legal attestations, and unknown required fields.</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input name="requirePerJobPermissionForOtherPortals" type="checkbox" defaultChecked={rules.requirePerJobPermissionForOtherPortals} className="mt-1 h-4 w-4 rounded border-line text-brand" />
            <span>For Greenhouse, Lever, company portals, and manual portals, ask the user for per-job permission before final submit.</span>
          </label>
          <label className="block max-w-xs">
            <span className="text-sm font-semibold text-slate-700">Local browser port</span>
            <input name="localBrowserPort" type="number" min="1024" max="65535" defaultValue={rules.localBrowserPort} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
        </div>
        <div className="grid gap-2 rounded-md border border-line bg-field p-3 md:col-span-2">
          <p className="text-sm font-semibold text-slate-700">Wake me only for</p>
          {[
            ["wakeForUnknownQuestions", "A question not covered by saved answers", rules.wakeForUnknownQuestions],
            ["wakeForLegalAttestations", "Legal/EEO/disability/veteran attestations that need fresh consent", rules.wakeForLegalAttestations],
            ["wakeForLoginOrCaptcha", "Login, OTP, CAPTCHA, or blocked portal session", rules.wakeForLoginOrCaptcha]
          ].map(([name, label, checked]) => (
            <label key={String(name)} className="flex items-center gap-2 text-sm text-slate-700">
              <input name={String(name)} type="checkbox" defaultChecked={Boolean(checked)} className="h-4 w-4 rounded border-line text-brand" />
              {label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 rounded-md border border-line bg-field p-3 md:col-span-2">
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input name="useFallbackForNonSensitiveUnknowns" type="checkbox" defaultChecked={rules.useFallbackForNonSensitiveUnknowns} className="mt-1 h-4 w-4 rounded border-line text-brand" />
            <span>
              Use a fallback value for missing non-sensitive fields. Sponsorship, work authorization, name, email, and phone still stop the run.
            </span>
          </label>
          <label className="block max-w-xs">
            <span className="text-sm font-semibold text-slate-700">Fallback value</span>
            <input name="nonSensitiveFallbackValue" defaultValue={rules.nonSensitiveFallbackValue || "*"} maxLength={12} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
        </div>
        <label className="block md:col-span-2">
          <span className="text-sm font-semibold text-slate-700">Reusable batch authorization text</span>
          <textarea name="batchAuthorizationText" rows={3} defaultValue={rules.batchAuthorizationText ?? ""} placeholder="I authorize CareerPilot to attempt eligible applications using my saved resume, profile, and reusable answers, and to stop on unknown/legal/login/CAPTCHA issues." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button className="focus-ring rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black">Save Sleep Mode</button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}

export function AutopilotAuthorizeForm({ defaultAuthorization }: { defaultAuthorization?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function authorize(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization: form.get("authorization") })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? data.message : data.error ?? "Authorization failed");
    router.refresh();
  }

  return (
    <form onSubmit={authorize} className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <h2 className="text-xl font-semibold text-ink">Authorize Overnight Batch</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        This creates an auditable batch authorization. A connected browser runner can attempt eligible jobs and must capture external portal evidence before anything is recorded as applied.
      </p>
      <textarea name="authorization" rows={4} defaultValue={defaultAuthorization ?? ""} required className="focus-ring mt-4 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="focus-ring rounded-md bg-[#2f7669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#265f55]">Authorize Batch</button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}
