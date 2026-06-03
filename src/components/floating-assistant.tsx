import Link from "next/link";
import { MessageCircle, Send } from "lucide-react";

export function FloatingAssistant() {
  return (
    <aside className="fixed bottom-24 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6" aria-label="Assistant and feedback">
      <Link
        href="/assistant"
        className="focus-ring group inline-flex items-center gap-3 rounded-full border border-white/70 bg-[#13231f] px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-emerald-950/20 backdrop-blur-xl transition hover:bg-black"
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/12">
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="hidden sm:inline">Ask CareerPilot</span>
      </Link>
      <Link
        href="/feedback"
        className="focus-ring inline-flex items-center gap-2 rounded-full border border-line bg-white/86 px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg shadow-slate-900/10 backdrop-blur-xl hover:bg-white hover:text-ink"
      >
        <Send aria-hidden="true" className="h-3.5 w-3.5" />
        Feedback
      </Link>
    </aside>
  );
}
