"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApplicationSubmitPanel({ applicationId }: { applicationId: string }) {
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
        notes: form.get("notes")
      })
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Submission recorded" : data.error ?? "Submission failed");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea name="notes" rows={3} placeholder="Notes" className="focus-ring w-full rounded-md border border-line px-3 py-2" />
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 rounded border-line text-brand" />
        <span>I confirm that the information is accurate and I want to submit this application.</span>
      </label>
      <button disabled={!confirmed} className="focus-ring w-full rounded-md bg-brand px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        Submit Application
      </button>
      {message ? <p className="text-sm text-slate-500">{message}</p> : null}
    </form>
  );
}
