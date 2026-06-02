"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SettingsActions() {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");

  async function deleteAccount() {
    const response = await fetch("/api/settings/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(data.error ?? "Account deletion failed");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-ink">Export Data</h2>
        <p className="mt-2 text-sm text-slate-600">Download the profile, resume, job, draft, and application records stored for your account.</p>
        <a href="/api/settings/export" className="focus-ring mt-4 inline-flex rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand/90">
          Export JSON
        </a>
      </div>
      <div className="rounded-lg border border-coral/30 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-ink">Delete Account</h2>
        <p className="mt-2 text-sm text-slate-600">This removes your profile, jobs, resumes, drafts, applications, and audit-linked account records.</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="DELETE" className="focus-ring rounded-md border border-line px-3 py-2" />
          <button onClick={deleteAccount} className="focus-ring rounded-md bg-coral px-3 py-2 text-sm font-semibold text-white">
            Delete Account
          </button>
        </div>
        {message ? <p className="mt-2 text-sm text-red-700">{message}</p> : null}
      </div>
    </div>
  );
}
