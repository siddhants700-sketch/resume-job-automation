"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Download, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";

type ExtensionStatus = "checking" | "installed" | "missing";

function StepCard({
  ready,
  title,
  description,
  action
}: {
  ready: boolean;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <article className={`rounded-2xl border p-4 shadow-sm backdrop-blur-xl ${ready ? "border-emerald-300 bg-emerald-50 text-slate-950" : "border-white bg-white text-slate-950"}`}>
      <div className="flex items-start gap-3">
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ready ? "bg-emerald-700 text-white" : "bg-[#13231f] text-white"}`}>
          {ready ? <CheckCircle2 aria-hidden="true" className="h-5 w-5" /> : <LockKeyhole aria-hidden="true" className="h-5 w-5" />}
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-950">{title}</h3>
          <p className="mt-1 text-sm leading-5 text-slate-700">{description}</p>
          {!ready && action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </article>
  );
}

export function SetupGate({
  userName,
  linkedInConnected,
  googleConnected
}: {
  userName: string;
  linkedInConnected: boolean;
  googleConnected: boolean;
}) {
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>("checking");
  const [lastChecked, setLastChecked] = useState(0);
  const [copiedExtensionsAddress, setCopiedExtensionsAddress] = useState(false);

  const checkExtension = useCallback(() => {
    setExtensionStatus("checking");
    setLastChecked(Date.now());
    window.postMessage({ source: "careerpilot-web", type: "CAREERPILOT_EXTENSION_PING" }, window.location.origin);
    window.setTimeout(() => {
      setExtensionStatus((current) => (current === "checking" ? "missing" : current));
    }, 900);
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.source === "careerpilot-extension" && data.type === "CAREERPILOT_EXTENSION_READY") {
        setExtensionStatus("installed");
      }
    }

    window.addEventListener("message", onMessage);
    checkExtension();
    return () => window.removeEventListener("message", onMessage);
  }, [checkExtension]);

  const extensionInstalled = extensionStatus === "installed";
  const complete = extensionInstalled && linkedInConnected && googleConnected;
  const checklist = useMemo(
    () => [
      extensionInstalled,
      linkedInConnected,
      googleConnected
    ].filter(Boolean).length,
    [extensionInstalled, linkedInConnected, googleConnected]
  );

  async function copyExtensionsAddress() {
    try {
      await navigator.clipboard.writeText("chrome://extensions");
    } catch {
      window.prompt("Copy this address into Chrome", "chrome://extensions");
    }
    setCopiedExtensionsAddress(true);
    window.setTimeout(() => setCopiedExtensionsAddress(false), 2200);
  }

  if (complete) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/35 px-4 py-6 backdrop-blur-md">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/75 bg-white/88 p-5 text-ink shadow-2xl shadow-emerald-950/18 backdrop-blur-2xl sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-200 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#10201c]">
              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              Required setup
            </p>
            <h2 className="mt-4 text-2xl font-semibold tracking-normal text-ink">Welcome, {userName}. Connect the browser first.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700">
              CareerPilot needs these three connections before profiles, job search, resumes, and autopilot unlock. This keeps the flow simple and avoids fake sessions later.
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-slate-950 shadow-sm">
            <p className="text-2xl font-semibold">{checklist}/3</p>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-700">Ready</p>
          </div>
        </div>

        <div className="mt-5 grid gap-3">
          <StepCard
            ready={extensionInstalled}
            title="Install CareerPilot Chrome Companion"
            description="This lets the website open the approved browser session and detect that the user has signed into LinkedIn."
            action={
              <div className="flex flex-wrap gap-2">
                <a href="/downloads/careerpilot-browser-companion.zip" download className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105">
                  <Download aria-hidden="true" className="h-4 w-4" />
                  Download companion
                </a>
                <button type="button" onClick={checkExtension} className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105">
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  I installed it, check again
                </button>
                <button type="button" onClick={copyExtensionsAddress} className="focus-ring glass-secondary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-white">
                  <Copy aria-hidden="true" className="h-4 w-4" />
                  {copiedExtensionsAddress ? "Copied" : "Copy chrome://extensions"}
                </button>
              </div>
            }
          />
          <StepCard
            ready={linkedInConnected}
            title="Connect LinkedIn"
            description="CareerPilot stores the approved LinkedIn connection status and uses the browser companion for the real signed-in session."
            action={
              <Link href="/api/oauth/linkedin/start" className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105">
                Connect LinkedIn
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </Link>
            }
          />
          <StepCard
            ready={googleConnected}
            title="Connect Google"
            description="CareerPilot uses Google identity/email consent for account confidence and future confirmation tracking."
            action={
              <Link href="/api/oauth/google/start" className="focus-ring glass-primary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold hover:brightness-105">
                Connect Google
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </Link>
            }
          />
        </div>

        {extensionStatus === "missing" ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-[#fff7ed] px-4 py-3 text-sm leading-6 text-[#3b2412]">
            <p className="font-semibold">Where do I install it from?</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Click <span className="font-semibold">Download companion</span> and unzip the downloaded file.</li>
              <li>Copy <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#10201c]">chrome://extensions</code>, paste it into Chrome's address bar, and press Enter.</li>
              <li>Turn on <span className="font-semibold">Developer mode</span>, click <span className="font-semibold">Load unpacked</span>, and select the unzipped companion folder.</li>
              <li>Come back here and click <span className="font-semibold">I installed it, check again</span>.</li>
            </ol>
            <p className="mt-2">Chrome blocks normal websites from opening the Extensions page directly, so CareerPilot copies the address for you instead.</p>
          </div>
        ) : null}
        {lastChecked ? <p className="mt-4 text-xs text-slate-500">Last checked {new Date(lastChecked).toLocaleTimeString()}.</p> : null}
      </div>
    </div>
  );
}
