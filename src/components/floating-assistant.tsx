"use client";

import Link from "next/link";
import { MessageCircle, Send } from "lucide-react";
import { useRef, useState } from "react";
import { ChatPanel } from "@/components/chat-panel";

export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function openAssistant() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  }

  function closeAssistant() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  }

  return (
    <aside
      className="fixed bottom-24 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6"
      aria-label="Assistant and feedback"
      onMouseEnter={openAssistant}
      onMouseLeave={closeAssistant}
    >
      {open ? (
        <div className="mb-2">
          <ChatPanel compact onClose={() => setOpen(false)} />
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        onFocus={openAssistant}
        aria-expanded={open}
        className="focus-ring group inline-flex items-center gap-3 rounded-full border border-white/70 bg-[#1d1d1f] px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-emerald-950/20 backdrop-blur-xl transition hover:bg-black"
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/12">
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="hidden sm:inline">{open ? "Close CareerPilot" : "Ask CareerPilot"}</span>
      </button>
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
