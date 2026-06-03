"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, Sparkles } from "lucide-react";

type ResumeLabResult = {
  id: string;
  title: string;
  atsScore: number;
  coverLetterCreated: boolean;
};

export function ResumeLabForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ResumeLabResult | null>(null);

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("include_cover_letter", formData.get("include_cover_letter") === "on" ? "true" : "false");
    setLoading(true);
    setMessage("");
    setResult(null);

    const response = await fetch("/api/resume-lab/generate", {
      method: "POST",
      body: formData
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setMessage(data.details ?? data.error ?? "Generation failed");
      return;
    }

    setResult(data.resume);
    setMessage("Resume generated. Review the PDF before applying outside CareerPilot.");
    router.refresh();
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
      <form onSubmit={generate} className="rounded-lg border border-white/60 bg-white/76 p-5 shadow-sm backdrop-blur-xl">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Standalone ATS builder</p>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Resume Lab</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Upload your current resume, paste one job description, and generate a tailored resume you can use outside the app.
          </p>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Current resume</span>
            <input name="resume" type="file" accept=".pdf,.docx,.txt,.rtf,application/pdf" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Target role</span>
            <input name="target_role" placeholder="Information Security Manager" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Company</span>
            <input name="company_name" placeholder="Grant Thornton, Google, etc." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Location</span>
            <input name="location" placeholder="Chicago, IL or Remote" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Job description</span>
            <textarea name="job_description" rows={13} required placeholder="Paste the full JD here, including responsibilities, requirements, preferred qualifications, and role context." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input name="include_cover_letter" type="checkbox" className="h-4 w-4 rounded border-line text-brand" />
            Generate cover letter too
          </label>
          <button disabled={loading} className="focus-ring inline-flex items-center justify-center gap-2 rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
            <Sparkles aria-hidden="true" className="h-4 w-4" />
            {loading ? "Generating..." : "Generate ATS Resume"}
          </button>
        </div>
        {message ? <p className="mt-4 rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-700">{message}</p> : null}
      </form>

      <aside className="rounded-lg border border-white/60 bg-white/72 p-5 shadow-sm backdrop-blur-xl">
        <h2 className="text-lg font-semibold text-ink">Output</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The resume uses the same strict one-page/two-page PDF renderer as the main workflow. Use it when you want the document only and plan to apply on another site yourself.
        </p>

        {result ? (
          <div className="mt-5 space-y-3 rounded-lg border border-line bg-field p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{result.title}</p>
                <p className="mt-1 text-sm text-slate-600">Estimated ATS match: {result.atsScore}%</p>
              </div>
              <span className="rounded-full bg-[#2f7669] px-3 py-1 text-xs font-semibold text-white">Ready</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/resumes/${result.id}`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-slate-50">
                <FileText aria-hidden="true" className="h-4 w-4" />
                Review
              </Link>
              <Link href={`/api/resume/${result.id}/download`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-slate-50">
                <Download aria-hidden="true" className="h-4 w-4" />
                Resume PDF
              </Link>
              <Link href={`/api/resume/${result.id}/download?format=word`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-slate-50">
                <Download aria-hidden="true" className="h-4 w-4" />
                Resume Word
              </Link>
              {result.coverLetterCreated ? (
                <>
                  <Link href={`/api/resume/${result.id}/cover-letter/download`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-slate-50">
                    <Download aria-hidden="true" className="h-4 w-4" />
                    Cover PDF
                  </Link>
                  <Link href={`/api/resume/${result.id}/cover-letter/download?format=word`} className="focus-ring inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-slate-50">
                    <Download aria-hidden="true" className="h-4 w-4" />
                    Cover Word
                  </Link>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="mt-5 rounded-lg border border-dashed border-line bg-field p-4 text-sm leading-6 text-slate-600">
            Your generated resume and download links will appear here.
          </div>
        )}
      </aside>
    </div>
  );
}
