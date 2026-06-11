import { clsx } from "clsx";
import { friendlyStatusLabel } from "@/lib/application-status";

const colors: Record<string, string> = {
  found: "bg-slate-100 text-slate-700 border-slate-200",
  selected: "bg-sky-50 text-sky-700 border-sky-200",
  resume_generated: "bg-brand/10 text-brand border-brand/20",
  draft: "bg-saffron/15 text-amber-800 border-saffron/30",
  ready_for_review: "bg-mint/10 text-emerald-800 border-mint/30",
  applied: "bg-emerald-100 text-emerald-800 border-emerald-200",
  submitted: "bg-emerald-100 text-emerald-800 border-emerald-200",
  failed: "bg-coral/10 text-red-700 border-coral/30",
  rejected: "bg-zinc-100 text-zinc-700 border-zinc-200",
  needs_user_info: "bg-saffron/15 text-amber-800 border-saffron/30",
  pending_user_input: "bg-saffron/15 text-amber-800 border-saffron/30",
  completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  abandoned: "bg-zinc-100 text-zinc-700 border-zinc-200",
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  inactive: "bg-zinc-100 text-zinc-700 border-zinc-200",
  easy_apply: "bg-sky-50 text-sky-700 border-sky-200",
  company_portal: "bg-indigo-50 text-indigo-700 border-indigo-200",
  workday: "bg-indigo-50 text-indigo-700 border-indigo-200",
  greenhouse: "bg-indigo-50 text-indigo-700 border-indigo-200",
  lever: "bg-indigo-50 text-indigo-700 border-indigo-200",
  manual: "bg-slate-100 text-slate-700 border-slate-200"
};

export function StatusBadge({ value }: { value?: string | null }) {
  const label = friendlyStatusLabel(value);
  return (
    <span className={clsx("inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-4", colors[value ?? ""] ?? colors.found)}>
      {label}
    </span>
  );
}
