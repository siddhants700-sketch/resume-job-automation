import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm font-semibold text-brand">
        CareerPilot
      </Link>
      <h1 className="mt-6 text-3xl font-semibold text-ink">Terms</h1>
      <div className="mt-6 space-y-4 text-slate-700">
        <p>Users are responsible for the accuracy of profile, resume, and application information.</p>
        <p>CareerPilot must be connected only to official APIs or compliant browser-assist workflows. It must not scrape restricted sites or bypass CAPTCHA, login, 2FA, anti-bot protections, or platform terms.</p>
        <p>All generated resume content must be reviewed by the user and must not include fabricated experience, employers, education, certifications, or skills.</p>
      </div>
    </main>
  );
}
