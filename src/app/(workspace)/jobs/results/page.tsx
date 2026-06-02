import { EmptyState } from "@/components/empty-state";
import { JobSelectionPanel } from "@/components/job-selection-panel";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/page-auth";

export default async function JobResultsPage() {
  const user = await requirePageUser();
  const jobs = await prisma.jobListing.findMany({
    where: { user_id: user.id, status: "found" },
    orderBy: { created_at: "desc" }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Job Results</h1>
        <p className="mt-1 text-sm text-slate-600">Select jobs before resume generation or application preparation.</p>
      </div>
      {jobs.length ? <JobSelectionPanel jobs={jobs} /> : <EmptyState title="No found jobs" />}
    </div>
  );
}
