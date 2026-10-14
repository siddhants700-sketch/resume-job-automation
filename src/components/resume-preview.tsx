import { AtsMeter } from "@/components/ats-meter";

export type ResumePreviewContent = {
  contact?: { name?: string; email?: string; phone?: string; location?: string; linkedin_url?: string | null; github_url?: string | null; portfolio_url?: string | null };
  headline?: string;
  targetRole?: string;
  professionalSummary?: string;
  coreSkills?: string[];
  workExperience?: { company_name: string; job_title: string; dates?: string; location?: string | null; bullets: string[]; tools: string[] }[];
  education?: { degree: string; school_name: string; field_of_study?: string | null; end_date?: string | null; details?: string[] }[];
  format?: { targetPages?: 1 | 2; reason?: string; generationMode?: string; templateKey?: string; templateSource?: string; warning?: string };
};

export function ResumePreview({ content, score }: { content: ResumePreviewContent; score: number }) {
  const contactLine = [
    content.contact?.phone,
    content.contact?.email,
    content.contact?.linkedin_url ?? content.contact?.github_url ?? content.contact?.portfolio_url
  ].filter(Boolean).join(" | ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-4 shadow-sm">
        <AtsMeter score={score} />
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold text-slate-600">
          <span className="rounded border border-line bg-field px-2 py-1">{content.format?.targetPages ?? 1}-page target</span>
          <span className="rounded border border-line bg-field px-2 py-1">{content.format?.generationMode === "openai" ? "AI drafted" : "Local fallback"}</span>
        </div>
      </div>
      {content.format?.warning ? <p className="mt-3 rounded-md border border-saffron/30 bg-saffron/10 px-3 py-2 text-sm text-amber-800">{content.format.warning}</p> : null}

      <article className="rounded-lg border border-line bg-white px-6 py-6 font-serif text-[11pt] leading-[1.18] text-black shadow-sm sm:px-10">
        <header className="text-center">
          <h2 className="text-[16pt] font-bold leading-tight">{content.contact?.name}</h2>
          <p className="leading-tight">{content.headline ?? content.targetRole}</p>
          <p className="text-[9.5pt] leading-tight">{contactLine}</p>
        </header>

        <section className="mt-3">
          <h3 className="border-b border-black pb-0.5 text-base font-bold leading-tight">Professional Summary</h3>
          <p className="mt-1">{content.professionalSummary}</p>
        </section>

        <section className="mt-2">
          <h3 className="border-b border-black pb-0.5 text-base font-bold leading-tight">Core Skills</h3>
          <p className="mt-1">{content.coreSkills?.join(", ")}</p>
        </section>

        <section className="mt-2">
          <h3 className="border-b border-black pb-0.5 text-base font-bold leading-tight">Experience</h3>
          <div className="mt-1 space-y-2">
            {content.workExperience?.map((experience) => (
              <div key={`${experience.company_name}-${experience.job_title}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="font-bold">{[experience.company_name, experience.location].filter(Boolean).join(", ")}</p>
                  {experience.dates ? <p className="shrink-0 text-right">{experience.dates}</p> : null}
                </div>
                <p className="italic leading-tight">{experience.job_title}</p>
                <ul className="mt-0.5 list-disc space-y-0 pl-5">
                  {experience.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-2">
          <h3 className="border-b border-black pb-0.5 text-base font-bold leading-tight">Education</h3>
          <div className="mt-1 space-y-1">
            {content.education?.map((education) => (
              <div key={`${education.degree}-${education.school_name}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="font-bold">{[education.degree, education.field_of_study].filter(Boolean).join(" in ")}</p>
                  {education.end_date ? <p className="shrink-0 text-right">{education.end_date}</p> : null}
                </div>
                <p>{education.school_name}</p>
                {education.details?.map((detail, index) => <p key={index}>{detail}</p>)}
              </div>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
