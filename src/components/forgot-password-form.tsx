"use client";

import Link from "next/link";
import { useState } from "react";

export function ForgotPasswordForm() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [debugResetUrl, setDebugResetUrl] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");
    setDebugResetUrl("");

    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: String(form.get("email") ?? "") })
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(typeof data.details === "string" ? data.details : data.error ?? "Could not request reset link");
      return;
    }

    setMessage(data.warning ?? data.message ?? "If an active account exists, a reset link has been sent.");
    setDebugResetUrl(data.debugResetUrl ?? "");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">Email</span>
        <input name="email" type="email" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      {message ? <p className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">{message}</p> : null}
      {debugResetUrl ? (
        <p className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">
          Temporary local reset link:{" "}
          <Link href={debugResetUrl} className="font-semibold text-brand">
            Reset password
          </Link>
        </p>
      ) : null}
      {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={loading} className="focus-ring w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
        {loading ? "Sending..." : "Send Reset Link"}
      </button>
    </form>
  );
}
