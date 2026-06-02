import { AppShell } from "@/components/app-shell";
import { requirePageUser } from "@/lib/page-auth";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return <AppShell user={user}>{children}</AppShell>;
}
