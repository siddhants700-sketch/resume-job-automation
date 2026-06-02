"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ClientActionButton({
  endpoint,
  label,
  method = "POST",
  body,
  confirmText,
  className = "rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand/90"
}: {
  endpoint: string;
  label: string;
  method?: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  confirmText?: string;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setLoading(true);
    setMessage("");
    const response = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setMessage(data.error ?? "Action failed");
      return;
    }
    setMessage("Done");
    router.refresh();
  }

  return (
    <div className="space-y-1">
      <button onClick={run} disabled={loading} className={`focus-ring disabled:opacity-60 ${className}`}>
        {loading ? "Working..." : label}
      </button>
      {message ? <p className="text-xs text-slate-500">{message}</p> : null}
    </div>
  );
}
