"use client";

import { SendHorizonal, X } from "lucide-react";
import { useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export function ChatPanel({ compact = false, onClose }: { compact?: boolean; onClose?: () => void }) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Ask me about your profile, a job posting, resume wording, cover letters, or the next application step."
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = input.trim();
    if (!prompt) return;

    const nextMessages: Message[] = [...messages, { role: "user", content: prompt }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: nextMessages })
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: response.ok ? data.message ?? "I could not generate a response." : data.error ?? "ChatGPT is not configured yet."
      }
    ]);
  }

  return (
    <section className={compact ? "flex h-[calc(100vh-9rem)] max-h-[620px] w-[calc(100vw-1.5rem)] max-w-[420px] flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl shadow-emerald-950/20" : "flex min-h-[68vh] flex-col rounded-lg border border-line bg-white shadow-sm"}>
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-semibold text-ink">CareerPilot ChatGPT</h2>
          <p className="mt-1 text-sm text-slate-600">Private career assistant using your signed-in profile context.</p>
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-slate-600 hover:bg-field" aria-label="Close assistant">
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`max-w-[82%] rounded-lg px-4 py-3 text-sm leading-6 ${message.role === "user" ? "ml-auto bg-ink text-white" : "bg-field text-slate-700"}`}>
            {message.content}
          </div>
        ))}
        {loading ? <div className="w-fit rounded-lg bg-field px-4 py-3 text-sm text-slate-600">Thinking...</div> : null}
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about a resume, cover letter, or job..."
          className="focus-ring min-w-0 flex-1 rounded-md border border-line px-3 py-2 text-sm"
        />
        <button disabled={loading || !input.trim()} className="focus-ring inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
          <SendHorizonal aria-hidden="true" className="h-4 w-4" />
          <span className={compact ? "sr-only" : ""}>Send</span>
        </button>
      </form>
    </section>
  );
}
