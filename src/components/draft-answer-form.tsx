"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { friendlyFieldLabel } from "@/lib/application-status";

export function DraftAnswerForm({ draftId, missingFields }: { draftId: string; missingFields: string[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
    setMessage(cont.ok ? "Draft moved to review" : data.error ?? "Draft saved");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      {missingFields.map((field) => (
        <label key={field} className="block">
          <span className="text-sm font-semibold text-slate-700">{friendlyFieldLabel(field)}</span>
          <input name={field} placeholder={field === "application_review" || field === "runner_exception" ? "Type retry, skip, or add anything CareerPilot should know." : ""} className="focus-ring mt-1 w-full rounded-md border border-line px-3 py-2" />
        </label>
      ))}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input name="save_to_profile" type="checkbox" className="h-4 w-4 rounded border-line text-brand" />
        Save reusable answers
      </label>
      <button className="focus-ring rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white">Save And Continue</button>
      {message ? <p className="text-sm text-slate-500">{message}</p> : null}
    </form>
  );
}
