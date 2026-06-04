import { AppShell } from "@/components/app-shell";
import { BatchProgressTracker } from "@/components/batch-progress-tracker";
import { WorkflowNextStep } from "@/components/workflow-next-step";
import { requirePageUser } from "@/lib/page-auth";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return (
    <AppShell user={user}>
      <WorkflowNextStep userId={user.id} />
      {children}
      <BatchProgressTracker />
    </AppShell>
  );
}
