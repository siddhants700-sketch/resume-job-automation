"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/password-field";

const inviteCode = process.env.NEXT_PUBLIC_INVITE_CODE || "743342";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [signupOtpStep, setSignupOtpStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingRecentLogin, setCheckingRecentLogin] = useState(mode === "login");
  const [typedInviteCode, setTypedInviteCode] = useState("");
  const inviteUnlocked = mode !== "signup" || typedInviteCode.trim() === inviteCode;

  function authDestination(role?: string) {
    const next = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("next");
    if (next?.startsWith("/") && !next.startsWith("//")) return next;
    return role === "master_admin" ? "/admin" : "/dashboard";
  }

  useEffect(() => {
    if (mode !== "login") return;

    let cancelled = false;
    async function restoreRecentLogin() {
      setCheckingRecentLogin(true);
      try {
        const response = await fetch("/api/auth/recent-login", { method: "POST" });
        const data = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.ok && data.user) {
          router.push(authDestination(data.user.role));
          router.refresh();
          return;
        }
      } finally {
        if (!cancelled) setCheckingRecentLogin(false);
      }
    }

    void restoreRecentLogin();
    return () => {
      cancelled = true;
    };
  }, [mode, router]);

  function messageFrom(data: { error?: unknown; details?: unknown }, fallback: string) {
    return typeof data.details === "string" ? data.details : typeof data.error === "string" ? data.error : fallback;
  }

  function handleVerificationRequired(data: { email?: string; warning?: string }) {
    setVerificationEmail(data.email ?? "");
    setNotice(data.warning ?? "Enter the 6-digit code sent to your email.");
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
            email: String(form.get("email") ?? ""),
            invite_code: String(form.get("invite_code") ?? "")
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

    router.push(authDestination(data.user?.role));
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

    router.push(authDestination(data.user?.role));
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
        <div className="glass-panel rounded-[16px] px-4 py-3 text-sm text-slate-700">
          <p className="font-semibold text-ink">Verify {verificationEmail}</p>
          <p className="mt-1">{notice}</p>
          <p className="mt-1">{signupOtpStep ? "Create your password after the email code is confirmed." : "Your password is never sent by email."}</p>
        </div>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Verification code</span>
          <input key="verification-code" name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className="focus-ring glass-field mt-1 w-full px-3 py-2" />
        </label>
        {signupOtpStep ? (
          <PasswordField name="password" label="Create password" minLength={10} autoComplete="new-password" />
        ) : null}
        {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
        <button disabled={loading} className="focus-ring glass-primary w-full px-4 py-2.5 text-sm font-semibold hover:brightness-105 disabled:opacity-60">
          {loading ? "Working..." : signupOtpStep ? "Verify & Create Account" : "Verify Email"}
        </button>
        <button type="button" onClick={resend} disabled={loading} className="focus-ring glass-secondary w-full px-4 py-2.5 text-sm font-semibold hover:bg-white disabled:opacity-60">
          Resend Code
        </button>
      </form>
    );
  }

  return (
    <form key={`${mode}-credentials`} onSubmit={onSubmit} className="space-y-4">
      {mode === "signup" ? (
        <>
          <label htmlFor="signup-full-name" className="block">
            <span className="text-sm font-semibold text-slate-700">Full name</span>
            <input id="signup-full-name" name="full_name" required className="focus-ring glass-field mt-1 w-full px-3 py-2" />
          </label>
          <label htmlFor="signup-invite-code" className="block">
            <span className="text-sm font-semibold text-slate-700">Invite code</span>
            <input
              id="signup-invite-code"
              name="invite_code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              value={typedInviteCode}
              onChange={(event) => setTypedInviteCode(event.target.value)}
              className="focus-ring glass-field mt-1 w-full px-3 py-2"
            />
            <span className={`mt-1 block text-xs font-semibold ${inviteUnlocked ? "text-emerald-700" : "text-slate-500"}`}>
              {inviteUnlocked ? "Invite accepted. Email code is unlocked." : "Enter the private invite code to unlock email OTP."}
            </span>
          </label>
        </>
      ) : null}
      <label htmlFor={`${mode}-email`} className="block">
        <span className="text-sm font-semibold text-slate-700">Email</span>
        <input id={`${mode}-email`} name="email" type="email" required className="focus-ring glass-field mt-1 w-full px-3 py-2" />
      </label>
      {mode === "login" ? (
        <PasswordField name="password" label="Password" minLength={1} autoComplete="current-password" />
      ) : null}
      {notice ? <p className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">{notice}</p> : null}
      {checkingRecentLogin ? <p className="rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">Checking your recent login...</p> : null}
      {error ? <p className="rounded-md border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={loading || checkingRecentLogin || !inviteUnlocked} className={`focus-ring w-full rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${inviteUnlocked ? "glass-primary hover:brightness-105" : "bg-slate-300"}`}>
        {loading || checkingRecentLogin ? "Working..." : mode === "signup" ? "Send Email Code" : "Sign In"}
      </button>
    </form>
  );
}
