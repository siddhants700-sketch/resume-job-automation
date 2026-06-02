import { JobSearchPanel } from "@/components/job-search-panel";

export default function JobSearchPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Job Search</h1>
        <p className="mt-1 text-sm text-slate-600">Approved API/search-provider workflow with sample fallback when keys are not configured.</p>
      </div>
      <JobSearchPanel />
    </div>
  );
}
