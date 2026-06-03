"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApplicationSubmitPanel({ applicationId, jobUrl }: { applicationId: string; jobUrl: string }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/applications/${applicationId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmation: confirmed,
        accuracy_checked: confirmed,
        external_submission_confirmed: confirmed,
        portal_confirmation: form.get("portal_confirmation"),
        notes: form.get("notes")
      })
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const confirmation = data.application?.confirmation_number ? ` Confirmation: ${data.application.confirmation_number}.` : "";
      const email =
        data.emailDelivery?.status === "sent"
          ? " Receipt email sent."
          : data.emailDelivery?.reason
            ? ` ${data.emailDelivery.reason}`
            : "";
      setMessage(`Submission recorded.${confirmation}${email}`);
    } else {
      setMessage(data.error ?? "Submission failed");
    }
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="rounded-md border border-line bg-field px-3 py-2 text-sm leading-6 text-slate-700">
        Open the employer or job portal. If CareerPilot browser-assist is filling the form, give per-job permission before final submit when the portal is outside this saved setup, then record the confirmation evidence here.
      </p>
      <a href={jobUrl} target="_blank" rel="noreferrer" className="focus-ring inline-flex w-full justify-center rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
        Open Application Portal
      </a>
      <input name="portal_confirmation" placeholder="Portal confirmation number or email subject, if shown" className="focus-ring w-full rounded-md border border-line px-3 py-2" />
      <textarea name="notes" rows={3} placeholder="Optional notes, e.g. submitted on LinkedIn and saw confirmation screen" className="focus-ring w-full rounded-md border border-line px-3 py-2" />
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 rounded border-line text-brand" />
        <span>I confirm this application was submitted on the external portal with my permission, and I want CareerPilot to save and email the record.</span>
      </label>
      <button disabled={!confirmed} className="focus-ring w-full rounded-md bg-brand px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        Record External Submission
      </button>
      {message ? <p className="text-sm text-slate-500">{message}</p> : null}
    </form>
  );
}
