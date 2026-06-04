import Link from "next/link";
import { AuthPageShell } from "@/components/auth-page-shell";
import { AuthForm } from "@/components/auth-form";

export default function SignupPage() {
  return (
    <AuthPageShell>
      <h1 className="text-2xl font-semibold text-ink">Create account</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">CareerPilot is invite-only right now. Enter the invite code, then verify the OTP sent to your email before creating a password.</p>
      <div className="mt-6">
        <AuthForm mode="signup" />
      </div>
      <p className="mt-5 text-sm text-slate-600">
        Already have access?{" "}
        <Link href="/login" className="font-semibold text-brand">
          Sign in
        </Link>
      </p>
    </AuthPageShell>
  );
}
