"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [debugCode, setDebugCode] = useState("");
  const [signupOtpStep, setSignupOtpStep] = useState(false);
  const [loading, setLoading] = useState(false);

  function messageFrom(data: { error?: unknown; details?: unknown }, fallback: string) {
    return typeof data.details === "string" ? data.details : typeof data.error === "string" ? data.error : fallback;
  }

  function handleVerificationRequired(data: { email?: string; warning?: string; debugCode?: string }) {
    setVerificationEmail(data.email ?? "");
    setNotice(data.warning ?? "Enter the 6-digit code sent to your email.");
    setDebugCode(data.debugCode ?? "");
    setSignupOtpStep(mode === "signup");
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const payload =
      mode === "signup"
        ? {
            full_name: String(form.get("full_name") ?? ""),
            email: String(form.get("email") ?? "")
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
      setError(messageFrom(data, "Authentication failed"));
      return;
    }

    if (data.requiresEmailVerification) {
      handleVerificationRequired(data);
      return;
    }

    router.push(data.user?.role === "master_admin" ? "/admin" : "/dashboard");
    router.refresh();
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const response = await fetch(signupOtpStep ? "/api/auth/complete-signup" : "/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: verificationEmail,
        code: String(form.get("code") ?? ""),
        ...(signupOtpStep ? { password: String(form.get("password") ?? "") } : {})
      })
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(messageFrom(data, "Verification failed"));
      return;
    }

    router.push(data.user?.role === "master_admin" ? "/admin" : "/dashboard");
    router.refresh();
  }

  async function resend() {
    setLoading(true);
    setError("");
    setNotice("");
    const response = await fetch("/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: verificationEmail })
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(messageFrom(data, "Could not resend code"));
      return;
    }
    handleVerificationRequired(data);
  }

  if (verificationEmail) {
    return (
      <form key="verify-email" onSubmit={verify} className="space-y-4">
        <div className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">
          <p className="font-semibold text-ink">Verify {verificationEmail}</p>
          <p className="mt-1">{notice}</p>
          <p className="mt-1">{signupOtpStep ? "Create your password after the email code is confirmed." : "Your password is never sent by email."}</p>
          {debugCode ? <p className="mt-2 font-semibold text-brand">Local test code: {debugCode}</p> : null}
        </div>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Verification code</span>
          <input key="verification-code" name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
        {signupOtpStep ? (
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Create password</span>
            <input name="password" type="password" required minLength={10} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
          </label>
        ) : null}
        {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
        <button disabled={loading} className="focus-ring w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
          {loading ? "Working..." : signupOtpStep ? "Verify & Create Account" : "Verify Email"}
        </button>
        <button type="button" onClick={resend} disabled={loading} className="focus-ring w-full rounded-md border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-field disabled:opacity-60">
          Resend Code
        </button>
      </form>
    );
  }

  return (
    <form key={`${mode}-credentials`} onSubmit={onSubmit} className="space-y-4">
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
      {mode === "login" ? (
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Password</span>
          <input name="password" type="password" required minLength={1} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
      ) : null}
      {notice ? <p className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">{notice}</p> : null}
      {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={loading} className="focus-ring w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
        {loading ? "Working..." : mode === "signup" ? "Send Email Code" : "Sign In"}
      </button>
    </form>
  );
}
