"use client";

import { useState, type ReactNode } from "react";

export function ResumeViewSwitcher({ pdfUrl, children }: { pdfUrl: string; children: ReactNode }) {
  const [view, setView] = useState<"pdf" | "text">("pdf");
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-lg border border-line bg-white p-1" aria-label="Resume view">
          {([ ["pdf", "Exact PDF"], ["text", "Readable view"] ] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`focus-ring rounded-md px-3 py-2 text-sm font-semibold ${view === value ? "bg-ink text-white" : "text-slate-600 hover:bg-field"}`}>{label}</button>
          ))}
        </div>
        <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="focus-ring text-sm font-semibold text-blue-700 underline">Open PDF in a new tab</a>
      </div>
      {view === "pdf" ? (
        <div className="overflow-hidden rounded-lg border border-line bg-slate-100">
          <p className="border-b border-line bg-white px-4 py-3 text-sm text-slate-600">This is the PDF used for downloads and applications. If it does not display, open it in a new tab or use Readable view.</p>
          <iframe title="Generated resume PDF" src={pdfUrl} className="h-[75vh] min-h-[480px] w-full border-0" />
        </div>
      ) : <><p className="text-sm text-slate-600">Text view for easy reading. Check Exact PDF for final spacing and page breaks.</p>{children}</>}
    </section>
  );
}
