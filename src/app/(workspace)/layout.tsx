import { AppShell } from "@/components/app-shell";
import { BatchProgressTracker } from "@/components/batch-progress-tracker";
import { WorkflowNextStep } from "@/components/workflow-next-step";
import { requirePageUser } from "@/lib/page-auth";
import { getSetupStatus } from "@/lib/setup-status";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const setup = await getSetupStatus(user.id);
  return (
    <AppShell user={user} setup={setup}>
      <WorkflowNextStep userId={user.id} />
      {children}
      <BatchProgressTracker />
    </AppShell>
  );
}
