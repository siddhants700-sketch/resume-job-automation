import Link from "next/link";
import { Briefcase, ClipboardList, FileText, Gauge, LayoutDashboard, MessageCircle, Search, Settings, Shield, UserRound } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LogoutButton } from "@/components/logout-button";

type ShellUser = {
  full_name: string;
  email: string;
  role: string;
};

const userNav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/jobs/search", label: "Job Search", icon: Search },
  { href: "/jobs/selected", label: "Selected Jobs", icon: ClipboardList },
  { href: "/resumes", label: "Resumes", icon: FileText },
  { href: "/assistant", label: "ChatGPT", icon: MessageCircle },
  { href: "/applications/review", label: "Review", icon: Gauge },
  { href: "/drafts", label: "Drafts", icon: Briefcase },
  { href: "/applications/applied", label: "Applied Jobs", icon: Briefcase },
  { href: "/settings", label: "Settings", icon: Settings }
];

const adminNav = [
  { href: "/admin", label: "Admin", icon: Shield },
  { href: "/admin/users", label: "Users", icon: UserRound },
  { href: "/admin/applications", label: "Applications", icon: ClipboardList },
  { href: "/admin/logs", label: "Logs", icon: FileText },
  { href: "/admin/analytics", label: "Analytics", icon: Gauge }
];

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const nav = user.role === "master_admin" ? [...userNav, ...adminNav] : userNav;

  return (
    <div className="min-h-screen bg-[#f4f7f3]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-white/10 bg-[#101716] text-white lg:block">
        <div className="flex h-16 items-center border-b border-white/10 px-5">
          <Link href="/dashboard" className="inline-flex items-center gap-3 text-sm font-semibold tracking-[0.12em] text-white">
            <BrandMark className="h-9 w-9" />
            <span>CareerPilot</span>
          </Link>
        </div>
        <nav className="space-y-1 px-3 py-4">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-white/66 hover:bg-white/10 hover:text-white">
                <Icon aria-hidden="true" className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 border-b border-line bg-white/86 shadow-sm backdrop-blur-xl">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div>
              <p className="text-sm text-slate-500">Signed in as</p>
              <p className="font-semibold text-ink">{user.full_name}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-line bg-field px-3 py-1 text-xs font-semibold capitalize text-slate-600">{user.role.replace(/_/g, " ")}</span>
              <LogoutButton />
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-line px-3 py-2 lg:hidden">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className="flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-field">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
