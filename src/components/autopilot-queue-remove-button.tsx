"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListX } from "lucide-react";
import { removeJobFromCompanionQueue } from "@/components/batch-progress-tracker";

export function AutopilotQueueRemoveButton({ jobId, jobTitle }: { jobId: string; jobTitle: string }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  async function remove() {
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch(`/api/autopilot/queue/${encodeURIComponent(jobId)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not remove this job from Autopilot.");
      await removeJobFromCompanionQueue(jobId);
      setMessage(`${jobTitle} was removed from the queue.`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove this job from Autopilot.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line/70 pt-3">
      <span aria-live="polite" className="text-xs text-slate-500">{message}</span>
      <button
        type="button"
        onClick={remove}
        disabled={working}
        title={`Remove ${jobTitle} from Autopilot`}
        className="focus-ring inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ListX aria-hidden="true" className="h-4 w-4" />
        {working ? "Removing..." : "Remove from queue"}
      </button>
    </div>
  );
}
