"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload =
      mode === "signup"
        ? {
            full_name: String(form.get("full_name") ?? ""),
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? "")
          }
        : {
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? "")
          };

    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Authentication failed");
      return;
    }

    router.push(data.user?.role === "master_admin" ? "/admin" : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mode === "signup" ? (
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Full name</span>
          <input name="full_name" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
      ) : null}
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">Email</span>
        <input name="email" type="email" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">Password</span>
        <input name="password" type="password" required minLength={mode === "signup" ? 10 : 1} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={loading} className="focus-ring w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
        {loading ? "Working..." : mode === "signup" ? "Create Account" : "Sign In"}
      </button>
    </form>
  );
}
