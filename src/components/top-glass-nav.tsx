"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, ClipboardList, FileText, Gauge, LayoutDashboard, MessageCircle, Moon, Search, Settings, Shield, Sparkles, UserRound } from "lucide-react";

const userNav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/autopilot", label: "Autopilot", icon: Moon },
  { href: "/resume-lab", label: "ATS Resume", icon: Sparkles },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/jobs/search", label: "Search", icon: Search },
  { href: "/jobs/selected", label: "Selected", icon: ClipboardList },
  { href: "/resumes", label: "Resumes", icon: FileText },
  { href: "/assistant", label: "ChatGPT", icon: MessageCircle },
  { href: "/applications/review", label: "Review", icon: Gauge },
  { href: "/drafts", label: "Drafts", icon: Briefcase },
  { href: "/applications/applied", label: "Applied", icon: Briefcase },
  { href: "/settings", label: "Settings", icon: Settings }
];

const adminNav = [
  { href: "/admin", label: "Admin", icon: Shield },
  { href: "/admin/users", label: "Users", icon: UserRound },
  { href: "/admin/applications", label: "Applications", icon: ClipboardList },
  { href: "/admin/logs", label: "Logs", icon: FileText },
  { href: "/admin/analytics", label: "Analytics", icon: Gauge }
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TopGlassNav({ role }: { role: string }) {
  const pathname = usePathname();
  const nav = role === "master_admin" ? [...userNav, ...adminNav] : userNav;

  return (
    <nav className="no-scrollbar flex gap-2 overflow-x-auto px-3 pb-3 sm:px-6">
      {nav.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`focus-ring inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              active
                ? "border-[#13231f] bg-[#13231f] text-white shadow-lg shadow-emerald-950/18"
                : "border-white/55 bg-white/58 text-slate-700 shadow-sm shadow-slate-900/5 hover:border-[#2f7669]/30 hover:bg-white/82 hover:text-ink"
            }`}
          >
            <Icon aria-hidden="true" className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
