import Link from "next/link";
import { AuthPageShell } from "@/components/auth-page-shell";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <AuthPageShell>
      <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Use your private career workspace credentials.</p>
      <div className="mt-6">
        <AuthForm mode="login" />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <Link href="/forgot-password" className="font-semibold text-brand">
          Forgot password?
        </Link>
        <p>
          Need an account?{" "}
          <Link href="/signup" className="font-semibold text-brand">
            Create one
          </Link>
        </p>
      </div>
    </AuthPageShell>
  );
}
