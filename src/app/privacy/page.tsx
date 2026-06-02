import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm font-semibold text-brand">
        CareerPilot
      </Link>
      <h1 className="mt-6 text-3xl font-semibold text-ink">Privacy Policy</h1>
      <div className="mt-6 space-y-4 text-slate-700">
        <p>CareerPilot stores personal career information only to provide profile, resume, job-search, draft, and application-review features.</p>
        <p>User data is scoped by account. Regular users cannot access another user's data, and master-admin access is reserved for authorized administration.</p>
        <p>Applications require user approval before submission is recorded. The system does not sell user data or bypass third-party security controls.</p>
        <p>Users can export their data or delete their account from Settings.</p>
      </div>
    </main>
  );
}
