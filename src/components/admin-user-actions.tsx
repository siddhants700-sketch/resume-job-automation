"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminUserActions({ userId, isActive }: { userId: string; isActive: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function update(body: unknown) {
    const response = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Updated" : data.error ?? "Update failed");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => update({ is_active: !isActive })} className="focus-ring rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-field">
        {isActive ? "Deactivate" : "Activate"}
      </button>
      <button onClick={() => update({ reset_access: true })} className="focus-ring rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand/90">
        Reset Access
      </button>
      {message ? <span className="text-xs text-slate-500">{message}</span> : null}
    </div>
  );
}
