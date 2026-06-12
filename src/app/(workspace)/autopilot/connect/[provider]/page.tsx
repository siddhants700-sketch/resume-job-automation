import Link from "next/link";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { oauthCredentials, oauthProvider } from "@/lib/oauth";
import { requirePageUser } from "@/lib/page-auth";

export default async function ConnectProviderPage({
  params,
  searchParams
}: {
  params: Promise<{ provider: string }>;
  searchParams?: Promise<{ error?: string }>;
}) {
  await requirePageUser();
  const { provider } = await params;
  const query = await searchParams;
  const config = oauthProvider(provider);

  if (!config) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/autopilot" className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><ArrowLeft className="h-4 w-4" /> Back to Autopilot</Link>
        <div className="glass-panel p-6">
          <h1 className="text-2xl font-semibold text-ink">Connection not found</h1>
          <p className="mt-2 text-sm text-slate-600">CareerPilot can connect Google and LinkedIn.</p>
        </div>
      </div>
    );
  }

  const credentials = oauthCredentials(config);
  const missingSetup = !credentials.configured;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/autopilot" className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><ArrowLeft className="h-4 w-4" /> Back to Autopilot</Link>

      <section className="glass-panel p-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1d1d1f] text-white">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0071e3]">Connect account</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">Connect {config.label}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              You will be sent to {config.label} to sign in and approve access. CareerPilot never sees your {config.label} password.
            </p>
          </div>
        </div>

        {query?.error ? (
          <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {query.error === "setup" ? `${config.label} connection needs provider keys before it can go live.` : `Could not connect ${config.label}. Please try again.`}
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/65 bg-white/54 p-4 backdrop-blur-xl">
            <h2 className="font-semibold text-ink">CareerPilot will request</h2>
            <ul className="mt-3 space-y-2 text-sm leading-5 text-slate-700">
              {config.permissions.map((permission) => (
                <li key={permission}>- {permission}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-white/65 bg-white/54 p-4 backdrop-blur-xl">
            <h2 className="font-semibold text-ink">CareerPilot will use it for</h2>
            <ul className="mt-3 space-y-2 text-sm leading-5 text-slate-700">
              <li>- Matching your saved profile to selected jobs.</li>
              <li>- Running approved application batches.</li>
              <li>- Notifying you when it filled best-guess answers.</li>
            </ul>
          </div>
        </div>

        {missingSetup ? (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            <p className="font-semibold">{config.label} is not live yet.</p>
            <p>Provider keys still need to be configured in Vercel before this connection can go live.</p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {missingSetup ? (
            <button disabled className="glass-primary px-4 py-2.5 text-sm font-semibold opacity-50">Continue to {config.label}</button>
          ) : (
            <Link href={`/api/oauth/${config.provider}/start`} className="focus-ring glass-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold hover:brightness-105">
              Continue to {config.label}
              <ExternalLink aria-hidden="true" className="h-4 w-4" />
            </Link>
          )}
          <Link href="/autopilot" className="focus-ring glass-secondary px-4 py-2.5 text-sm font-semibold hover:bg-white">Cancel</Link>
        </div>
      </section>
    </div>
  );
}
