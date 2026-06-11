import Link from "next/link";
import { BackButton } from "@/components/back-button";
import { BrandMark } from "@/components/brand-mark";
import { FloatingAssistant } from "@/components/floating-assistant";
import { LogoutButton } from "@/components/logout-button";
import { SetupGate } from "@/components/setup-gate";
import { TopGlassNav } from "@/components/top-glass-nav";

type ShellUser = {
  full_name: string;
  email: string;
  role: string;
};

type SetupStatus = {
  linkedInConnected: boolean;
  googleConnected: boolean;
};

export function AppShell({ user, setup, children }: { user: ShellUser; setup: SetupStatus; children: React.ReactNode }) {
  const demoEmail = (process.env.DEMO_USER_EMAIL || "user@example.com").toLowerCase();
  const isDemoUser = process.env.DEMO_MODE === "true" && user.email.toLowerCase() === demoEmail;
  const serverLocked = !isDemoUser && (!setup.linkedInConnected || !setup.googleConnected);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#e8fff6_0,#f6f7f2_32%,#eef7ff_70%,#fff6e8_100%)]">
      <header className="sticky top-0 z-20 border-b border-white/45 bg-white/36 shadow-lg shadow-slate-900/6 backdrop-blur-2xl">
        <div className="mx-auto max-w-[1500px] px-3 py-3 sm:px-6">
          <div className="glass-panel">
            <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <BackButton />
                <Link href="/dashboard" className="inline-flex min-w-0 items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
                  <BrandMark className="h-10 w-10" />
                  <span className="truncate">CareerPilot</span>
                </Link>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
                <div className="hidden text-right sm:block">
                  <p className="text-xs text-slate-500">Signed in as</p>
                  <p className="text-sm font-semibold text-ink">{user.full_name}</p>
                </div>
                <LogoutButton />
              </div>
            </div>
            <div className="border-t border-white/60 px-3 pb-3 pt-3">
              <TopGlassNav role={user.role} locked={serverLocked} />
            </div>
          </div>
        </div>
      </header>
      <main className={`mx-auto max-w-[1500px] px-4 py-6 pb-32 transition sm:px-6 lg:px-8 ${serverLocked ? "pointer-events-none select-none opacity-35 grayscale" : ""}`}>{children}</main>
      {isDemoUser ? null : <SetupGate userName={user.full_name} linkedInConnected={setup.linkedInConnected} googleConnected={setup.googleConnected} />}
      <FloatingAssistant />
    </div>
  );
}
