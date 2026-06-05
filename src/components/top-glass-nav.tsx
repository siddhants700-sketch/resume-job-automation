"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, ClipboardList, FileText, Gauge, LayoutDashboard, Moon, Search, Settings, Shield, Sparkles, UserRound } from "lucide-react";

const userNav = [
  { href: "/dashboard", label: "Job Dashboard", icon: LayoutDashboard },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/jobs/search", label: "Search", icon: Search },
  { href: "/jobs/selected", label: "Selected", icon: ClipboardList },
  { href: "/autopilot", label: "Autopilot", icon: Moon },
  { href: "/resumes", label: "Resumes", icon: FileText },
  { href: "/applications/applied", label: "Applied", icon: Briefcase },
  { href: "/drafts", label: "Drafts", icon: Briefcase },
  { href: "/resume-lab", label: "ATS Resume", icon: Sparkles },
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

export function TopGlassNav({ role, locked = false }: { role: string; locked?: boolean }) {
  const pathname = usePathname();
  const nav = role === "master_admin" ? [...userNav, ...adminNav] : userNav;

  return (
    <nav className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
      {nav.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        const className = `focus-ring inline-flex h-10 shrink-0 items-center gap-2 px-3 text-xs font-semibold transition sm:text-sm ${
          locked
            ? "glass-pill cursor-not-allowed text-slate-400 opacity-45"
            : active
              ? "glass-pill-active"
              : "glass-pill text-slate-700 hover:border-[#2f7669]/30 hover:bg-white/82 hover:text-ink"
        }`;
        const content = (
          <>
            <Icon aria-hidden="true" className="h-4 w-4" />
            {item.label}
          </>
        );
        return locked ? (
          <span key={item.href} aria-disabled="true" className={className}>
            {content}
          </span>
        ) : (
          <Link key={item.href} href={item.href} className={className}>
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
