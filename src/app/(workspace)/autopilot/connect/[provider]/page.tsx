import Link from "next/link";
import { headers } from "next/headers";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { oauthCredentials, oauthProvider, oauthRedirectUri } from "@/lib/oauth";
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
        <div className="rounded-lg border border-line bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-ink">Connection not found</h1>
          <p className="mt-2 text-sm text-slate-600">CareerPilot can connect Google, LinkedIn, and Indeed.</p>
        </div>
      </div>
    );
  }

  const credentials = oauthCredentials(config);
  const missingSetup = !credentials.configured;
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const forwardedProto = requestHeaders.get("x-forwarded-proto") || "https";
  const liveBaseUrl = forwardedHost ? `${forwardedProto}://${forwardedHost}` : undefined;
  const redirectUri = oauthRedirectUri(config.provider, liveBaseUrl);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/autopilot" className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><ArrowLeft className="h-4 w-4" /> Back to Autopilot</Link>

      <section className="rounded-xl border border-white/60 bg-white/80 p-6 shadow-sm backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#13231f] text-white">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Connect account</p>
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
          <div className="rounded-lg border border-line bg-field p-4">
            <h2 className="font-semibold text-ink">CareerPilot will request</h2>
            <ul className="mt-3 space-y-2 text-sm leading-5 text-slate-700">
              {config.permissions.map((permission) => (
                <li key={permission}>- {permission}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-line bg-field p-4">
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
            <p>Add `{config.envPrefix}_OAUTH_CLIENT_ID` and `{config.envPrefix}_OAUTH_CLIENT_SECRET` in Vercel, then set the redirect URL to:</p>
            <code className="mt-2 block overflow-x-auto rounded-md bg-white px-3 py-2 text-xs text-amber-950">{redirectUri}</code>
          </div>
        ) : null}

        <div className="mt-4 rounded-lg border border-line bg-white/70 p-4 text-sm leading-6 text-slate-700">
          <p className="font-semibold text-ink">Callback URL to register</p>
          <p>Copy this exact URL into {config.label}. It must match character-for-character.</p>
          <code className="mt-2 block overflow-x-auto rounded-md bg-field px-3 py-2 text-xs text-ink">{redirectUri}</code>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {missingSetup ? (
            <button disabled className="rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white opacity-50">Continue to {config.label}</button>
          ) : (
            <Link href={`/api/oauth/${config.provider}/start`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black">
              Continue to {config.label}
              <ExternalLink aria-hidden="true" className="h-4 w-4" />
            </Link>
          )}
          <Link href="/autopilot" className="focus-ring rounded-md border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-field">Cancel</Link>
        </div>
      </section>
    </div>
  );
}
