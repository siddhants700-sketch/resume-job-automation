"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ResetPasswordForm({ initialEmail, initialToken }: { initialEmail: string; initialToken: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirm_password") ?? "");

    if (password !== confirmPassword) {
      setLoading(false);
      setError("Passwords do not match.");
      return;
    }

    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: String(form.get("email") ?? ""),
        token: String(form.get("token") ?? ""),
        password
      })
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(typeof data.details === "string" ? data.details : data.error ?? "Password reset failed");
      return;
    }

    router.push(data.user?.role === "master_admin" ? "/admin" : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">Email</span>
        <input name="email" type="email" required defaultValue={initialEmail} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      {initialToken ? (
        <input name="token" type="hidden" value={initialToken} readOnly />
      ) : (
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Reset token</span>
          <input name="token" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
      )}
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">New password</span>
        <input name="password" type="password" required minLength={10} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      <label className="block">
        <span className="text-sm font-semibold text-slate-700">Confirm new password</span>
        <input name="confirm_password" type="password" required minLength={10} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>
      {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={loading} className="focus-ring w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
        {loading ? "Resetting..." : "Reset Password"}
      </button>
    </form>
  );
}
