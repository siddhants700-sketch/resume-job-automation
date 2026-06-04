"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, CheckCircle2, ExternalLink, Link2, Mail, Unlink, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AutopilotRules, ConnectedAccountProvider } from "@/lib/autopilot";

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
    description: "Use your signed-in LinkedIn account for Easy Apply style jobs and portal confirmations.",
    signInUrl: "https://www.linkedin.com/login",
    icon: BriefcaseBusiness
  },
  {
    provider: "indeed",
    label: "Indeed",
    description: "Use your signed-in Indeed account for matching jobs and application forms.",
    signInUrl: "https://secure.indeed.com/auth",
    icon: UserCheck
  },
  {
    provider: "google",
    label: "Google",
    description: "Use the same Google email identity for confirmation tracking and CareerPilot receipts.",
    signInUrl: "https://accounts.google.com/",
    icon: Mail
  }
];

export function AccountConnectionPanel({ rules }: { rules: AutopilotRules }) {
  const router = useRouter();
  const [pendingProvider, setPendingProvider] = useState<ConnectedAccountProvider | null>(null);
  const [message, setMessage] = useState("");

  async function saveConnection(provider: ConnectedAccountProvider, action: "connect" | "disconnect") {
    const response = await fetch("/api/autopilot/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, action })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? data.message : data.error ?? "Account update failed");
    setPendingProvider(null);
    router.refresh();
  }

  return (
    <section className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white">
          <Link2 aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 1</p>
          <h2 className="mt-1 text-xl font-semibold text-ink">Connect your accounts</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Sign in on the provider website, come back, and click the confirmation button. CareerPilot never asks for your provider password.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3">
        {accountCards.map((card) => {
          const account = rules.connectedAccounts?.[card.provider];
          const connected = account?.status === "connected";
          const Icon = card.icon;
          return (
            <article key={card.provider} className="rounded-lg border border-line bg-white p-4">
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
                  </div>
                </div>
                {connected ? (
                  <button
                    type="button"
                    onClick={() => saveConnection(card.provider, "disconnect")}
                    className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-field sm:w-auto"
                  >
                    <Unlink aria-hidden="true" className="h-4 w-4" />
                    Disconnect
                  </button>
                ) : (
                  <div className="grid gap-2 sm:min-w-44">
                    <a
                      href={card.signInUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setPendingProvider(card.provider)}
                      className="focus-ring inline-flex items-center justify-center gap-2 rounded-md bg-[#13231f] px-3 py-2 text-sm font-semibold text-white hover:bg-black"
                    >
                      <ExternalLink aria-hidden="true" className="h-4 w-4" />
                      Connect
                    </a>
                    {pendingProvider === card.provider ? (
                      <button
                        type="button"
                        onClick={() => saveConnection(card.provider, "connect")}
                        className="focus-ring rounded-md border border-[#2f7669]/30 bg-emerald-50 px-3 py-2 text-sm font-semibold text-[#2f7669] hover:bg-emerald-100"
                      >
                        I signed in
                      </button>
                    ) : null}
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
      linkedInAccessConfirmed: rules.linkedInAccessConfirmed,
      workdayApprovalConfirmed: true,
      requirePerJobPermissionForOtherPortals: form.get("requirePerJobPermissionForOtherPortals") === "on",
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
    router.refresh();
  }

  return (
    <form onSubmit={save} className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 2</p>
        <h2 className="mt-2 text-xl font-semibold text-ink">Choose what CareerPilot can do</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Set simple limits once. CareerPilot can work through the approved batch and pause when it needs your attention.</p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="flex items-center gap-2 rounded-md border border-line bg-field px-3 py-2 text-sm font-semibold text-slate-700">
          <input name="enabled" type="checkbox" defaultChecked={rules.enabled} className="h-4 w-4 rounded border-line text-brand" />
          Turn on overnight batch mode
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
          <p className="text-sm font-semibold text-slate-700">Where to apply</p>
          {[
            ["allowEasyApply", "LinkedIn / Indeed jobs", rules.allowEasyApply],
            ["allowGreenhouseLever", "Greenhouse / Lever forms", rules.allowGreenhouseLever],
            ["allowCompanyPortals", "Company career pages", rules.allowCompanyPortals],
            ["allowWorkday", "Workday forms", rules.allowWorkday]
          ].map(([name, label, checked]) => (
            <label key={String(name)} className="flex items-center gap-2 text-sm text-slate-700">
              <input name={String(name)} type="checkbox" defaultChecked={Boolean(checked)} className="h-4 w-4 rounded border-line text-brand" />
              {label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 rounded-md border border-line bg-field p-3 md:col-span-2">
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input name="requirePerJobPermissionForOtherPortals" type="checkbox" defaultChecked={rules.requirePerJobPermissionForOtherPortals} className="mt-1 h-4 w-4 rounded border-line text-brand" />
            <span>Ask me before final submit when a site is unfamiliar or asks for something CareerPilot has not seen before.</span>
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
        <button className="focus-ring rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black">Save settings</button>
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
  const [message, setMessage] = useState("");
  const [approved, setApproved] = useState(false);
  const authorization =
    defaultAuthorization?.trim() ||
    `I approve CareerPilot to attempt this batch of ${attemptableJobs} eligible job application${attemptableJobs === 1 ? "" : "s"} using my connected accounts, saved resume, profile, and reusable answers. CareerPilot should pause for login, OTP, CAPTCHA, legal attestations, sensitive missing information, or unfamiliar final-submit steps.`;

  async function authorize(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/autopilot/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? data.message : data.error ?? "Authorization failed");
    router.refresh();
  }

  return (
    <form onSubmit={authorize} className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Step 3</p>
      <h2 className="mt-2 text-xl font-semibold text-ink">Approve the batch</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        One approval covers the eligible jobs in this run. CareerPilot pauses instead of guessing when a site asks for login, OTP, CAPTCHA, legal consent, or missing sensitive details.
      </p>
      <div className="mt-4 grid gap-3 rounded-lg border border-line bg-field p-4 text-sm text-slate-700">
        <p><span className="font-semibold text-ink">{connectedAccountCount}</span> connected account{connectedAccountCount === 1 ? "" : "s"}.</p>
        <p><span className="font-semibold text-ink">{attemptableJobs}</span> job{attemptableJobs === 1 ? "" : "s"} ready or attemptable.</p>
        {needsSetupJobs ? <p><span className="font-semibold text-ink">{needsSetupJobs}</span> job{needsSetupJobs === 1 ? "" : "s"} need profile details before CareerPilot can include them.</p> : null}
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} className="mt-1 h-4 w-4 rounded border-line text-brand" />
          <span>I approve CareerPilot to attempt this batch using my connected accounts and saved profile, and to pause when my input is needed.</span>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button disabled={!approved || attemptableJobs === 0 || connectedAccountCount === 0} className="focus-ring rounded-md bg-[#2f7669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#265f55] disabled:opacity-50">Approve and start batch</button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}
