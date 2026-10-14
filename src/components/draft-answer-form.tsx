"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { friendlyFieldLabel } from "@/lib/application-status";

export function DraftAnswerForm({ draftId, missingFields, questions = [] }: { draftId: string; missingFields: string[]; questions?: { field?: string; prompt?: string }[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [resumeUrl, setResumeUrl] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const user_answers = Object.fromEntries(missingFields.map((field) => [field, form.get(field)]));
      const save_to_profile = form.get("save_to_profile") === "on";

      const update = await fetch(`/api/drafts/${draftId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_answers, save_to_profile })
      });
      if (!update.ok) {
        const data = await update.json().catch(() => ({}));
        setMessage(data.error ?? "Draft update failed");
        return;
      }

      const cont = await fetch(`/api/drafts/${draftId}/continue`, { method: "POST" });
      const data = await cont.json().catch(() => ({}));
      setMessage(cont.ok ? data.message : data.error ?? "Draft saved");
      if (cont.ok) setResumeUrl(data.resumeUrl);
      router.refresh();
    } catch { setMessage("Could not connect. Check Drafts for saved progress before trying again."); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      {missingFields.map((field) => (
        <label key={field} className="block">
          <span className="text-sm font-semibold text-slate-700">{questions.find((question) => question.field === field)?.prompt || friendlyFieldLabel(field)}</span>
          <input required name={field} placeholder={field === "application_review" || field === "runner_exception" ? "Describe the information needed to continue." : ""} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
        </label>
      ))}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input name="save_to_profile" type="checkbox" className="h-4 w-4 rounded border-line text-brand" />
        Save reusable answers
      </label>
      <button disabled={busy} className="focus-ring rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white">{busy ? "Saving…" : "Save And Continue"}</button>
      {resumeUrl ? <Link href={resumeUrl} className="block font-semibold text-brand">Continue this application in Autopilot</Link> : null}
      {message ? <p className="text-sm text-slate-500">{message}</p> : null}
    </form>
  );
}
