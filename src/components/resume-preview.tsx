import { AtsMeter } from "@/components/ats-meter";

export type ResumePreviewContent = {
  contact?: { name?: string; email?: string; phone?: string; location?: string; linkedin_url?: string | null; github_url?: string | null; portfolio_url?: string | null };
  headline?: string;
  targetRole?: string;
  professionalSummary?: string;
  coreSkills?: string[];
  workExperience?: { company_name: string; job_title: string; dates?: string; location?: string | null; bullets: string[]; tools: string[] }[];
  education?: { degree: string; school_name: string; field_of_study?: string | null; end_date?: string | null }[];
  format?: { targetPages?: 1 | 2; reason?: string; generationMode?: string; warning?: string };
};

export function ResumePreview({ content, score }: { content: ResumePreviewContent; score: number }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 className="text-xl font-semibold text-ink">{content.contact?.name}</h2>
          <p className="mt-1 text-sm font-semibold text-slate-700">{content.headline ?? content.targetRole}</p>
          <p className="mt-1 text-sm text-slate-600">{[content.contact?.phone, content.contact?.email, content.contact?.location, content.contact?.linkedin_url ?? content.contact?.github_url ?? content.contact?.portfolio_url].filter(Boolean).join(" - ")}</p>
        </div>
        <div className="grid gap-2 sm:justify-items-end">
          <AtsMeter score={score} />
          <div className="flex flex-wrap gap-1.5 text-xs font-semibold text-slate-600 sm:justify-end">
            <span className="rounded border border-line bg-field px-2 py-1">{content.format?.targetPages ?? 1}-page target</span>
            <span className="rounded border border-line bg-field px-2 py-1">{content.format?.generationMode === "openai" ? "AI drafted" : "Local fallback"}</span>
          </div>
        </div>
      </div>
      {content.format?.warning ? <p className="mt-3 rounded-md border border-saffron/30 bg-saffron/10 px-3 py-2 text-sm text-amber-800">{content.format.warning}</p> : null}
      <section className="mt-4">
        <h3 className="text-sm font-semibold uppercase text-slate-500">Professional Summary</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">{content.professionalSummary}</p>
      </section>
      <section className="mt-4">
        <h3 className="text-sm font-semibold uppercase text-slate-500">Core Skills</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">{content.coreSkills?.join(", ")}</p>
      </section>
      <section className="mt-4 space-y-3">
        <h3 className="text-sm font-semibold uppercase text-slate-500">Experience</h3>
        {content.workExperience?.map((experience) => (
          <div key={`${experience.company_name}-${experience.job_title}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold text-ink">{experience.job_title} - {experience.company_name}</p>
              {experience.dates ? <p className="text-xs font-semibold text-slate-500">{experience.dates}</p> : null}
            </div>
            {experience.location ? <p className="text-xs text-slate-500">{experience.location}</p> : null}
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {experience.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="mt-4 space-y-2">
        <h3 className="text-sm font-semibold uppercase text-slate-500">Education</h3>
        {content.education?.map((education) => (
          <div key={`${education.degree}-${education.school_name}`} className="text-sm text-slate-700">
            <p className="font-semibold text-ink">{[education.degree, education.field_of_study].filter(Boolean).join(" in ")}</p>
            <p>{[education.school_name, education.end_date].filter(Boolean).join(" - ")}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
