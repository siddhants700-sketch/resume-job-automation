import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { FloatingAssistant } from "@/components/floating-assistant";
import { LogoutButton } from "@/components/logout-button";
import { TopGlassNav } from "@/components/top-glass-nav";

type ShellUser = {
  full_name: string;
  email: string;
  role: string;
};

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#e9f3ef_0,#f6f7f2_32%,#eef2ee_70%,#f8faf7_100%)]">
      <header className="sticky top-0 z-20 border-b border-white/45 bg-white/52 shadow-lg shadow-slate-900/6 backdrop-blur-2xl">
        <div className="mx-auto max-w-[1500px] px-3 py-3 sm:px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-white/64 bg-white/70 px-3 py-3 shadow-sm shadow-slate-900/6 backdrop-blur-2xl lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-4">
            <Link href="/dashboard" className="inline-flex min-w-0 items-center gap-3 text-sm font-semibold tracking-[0.12em] text-ink">
              <BrandMark className="h-10 w-10" />
              <span className="truncate">CareerPilot</span>
            </Link>
            <div className="col-span-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1">
              <TopGlassNav role={user.role} />
            </div>
            <div className="col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-3 lg:col-start-3">
              <div className="hidden text-right sm:block">
                <p className="text-xs text-slate-500">Signed in as</p>
                <p className="text-sm font-semibold text-ink">{user.full_name}</p>
              </div>
              <span className="rounded-full border border-white/65 bg-white/72 px-3 py-1 text-xs font-semibold capitalize text-slate-600 shadow-sm">{user.role.replace(/_/g, " ")}</span>
              <LogoutButton />
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] px-4 py-6 pb-32 sm:px-6 lg:px-8">{children}</main>
      <FloatingAssistant />
    </div>
  );
}
