import { AtsMeter } from "@/components/ats-meter";
import { canReadUserResource } from "@/lib/access-control";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";
import { notFound, redirect } from "next/navigation";

export default async function AtsReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const resume = await prisma.generatedResume.findUnique({ where: { id }, include: { job_listing: true } });
  if (!resume) notFound();
  if (!canReadUserResource(user, resume.user_id)) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">ATS Score Report</h1>
        <p className="mt-1 text-sm text-slate-600">Estimated internal match score. Actual employer systems vary.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <AtsMeter score={resume.ats_score} />
          <p className="mt-5 text-sm leading-6 text-slate-700">{resume.match_summary}</p>
        </section>
        <section className="rounded-lg border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Keyword Analysis</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold uppercase text-slate-500">Matched</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">{resume.matched_keywords.join(", ") || "None"}</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase text-slate-500">Missing</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">{resume.missing_keywords.join(", ") || "None"}</p>
            </div>
          </div>
          <h3 className="mt-5 text-sm font-semibold uppercase text-slate-500">Recommended Improvements</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {resume.recommendations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
