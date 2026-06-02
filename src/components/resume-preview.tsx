import { AtsMeter } from "@/components/ats-meter";

export type ResumePreviewContent = {
  contact?: { name?: string; email?: string; phone?: string; location?: string };
  professionalSummary?: string;
  coreSkills?: string[];
  workExperience?: { company_name: string; job_title: string; bullets: string[]; tools: string[] }[];
  education?: { degree: string; school_name: string; field_of_study?: string | null }[];
};

export function ResumePreview({ content, score }: { content: ResumePreviewContent; score: number }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 className="text-xl font-semibold text-ink">{content.contact?.name}</h2>
          <p className="text-sm text-slate-600">{[content.contact?.email, content.contact?.phone, content.contact?.location].filter(Boolean).join(" | ")}</p>
        </div>
        <AtsMeter score={score} />
      </div>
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
            <p className="font-semibold text-ink">{experience.job_title} - {experience.company_name}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {experience.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
