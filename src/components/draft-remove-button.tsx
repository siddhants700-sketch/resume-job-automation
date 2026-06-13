"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export function DraftRemoveButton({ draftId, jobTitle }: { draftId: string; jobTitle: string }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  async function removeDraft() {
    if (!window.confirm(`Remove ${jobTitle} from Drafts and the application queue?`)) return;
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch(`/api/drafts/${encodeURIComponent(draftId)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not remove this draft.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove this draft.");
      setWorking(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={removeDraft}
        disabled={working}
        className="focus-ring inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" />
        {working ? "Removing..." : "Remove draft"}
      </button>
      {message ? <p aria-live="polite" className="max-w-64 text-right text-xs text-rose-700">{message}</p> : null}
    </div>
  );
}
