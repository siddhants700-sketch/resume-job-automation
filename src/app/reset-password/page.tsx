import Link from "next/link";
import { ResetPasswordForm } from "@/components/reset-password-form";

type ResetPasswordPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = searchParams ? await searchParams : {};
  const email = firstValue(params.email);
  const token = firstValue(params.token);

  return (
    <main className="flex min-h-screen items-center justify-center bg-field px-4 py-10">
      <section className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-soft">
        <h1 className="text-2xl font-semibold text-ink">Choose new password</h1>
        <p className="mt-2 text-sm text-slate-600">Use the reset link from your email and set a new password.</p>
        <div className="mt-6">
          <ResetPasswordForm initialEmail={email} initialToken={token} />
        </div>
        <p className="mt-5 text-sm text-slate-600">
          Need another link?{" "}
          <Link href="/forgot-password" className="font-semibold text-brand">
            Request reset
          </Link>
        </p>
      </section>
    </main>
  );
}
