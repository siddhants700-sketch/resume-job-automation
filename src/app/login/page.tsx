import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-field px-4 py-10">
      <section className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-soft">
        <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
        <p className="mt-2 text-sm text-slate-600">Use your private career workspace credentials.</p>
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
      </section>
    </main>
  );
}
