import { JobSearchPanel } from "@/components/job-search-panel";

export default async function JobSearchPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const demoMode = demo === "1" && process.env.DEMO_MODE === "true";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Job Search</h1>
        <p className="mt-1 text-sm text-slate-600">{demoMode ? "Live demo workspace: sample results are ranked against Jordan's completed profile." : "Search jobs by title, location, and work style. CareerPilot ranks matches against your saved profile."}</p>
      </div>
      <JobSearchPanel demoMode={demoMode} />
    </div>
  );
}
