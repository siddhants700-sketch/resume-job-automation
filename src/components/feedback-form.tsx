"use client";

import { useState } from "react";
import { Mail, Send } from "lucide-react";

export function FeedbackForm({ defaultName, defaultEmail }: { defaultName: string; defaultEmail: string }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSending(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        topic: form.get("topic"),
        body: form.get("body"),
        contactMe: form.get("contactMe") === "on"
      })
    });
    const data = await response.json().catch(() => ({}));
    setSending(false);
    setMessage(response.ok ? data.message ?? "Feedback sent. Thank you." : data.error ?? "Could not send feedback.");
    if (response.ok) event.currentTarget.reset();
  }

  return (
    <form onSubmit={submit} className="rounded-lg border border-white/60 bg-white/80 p-5 shadow-sm backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#13231f] text-white">
          <Mail aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2f7669]">Feedback</p>
          <h1 className="mt-1 text-2xl font-semibold text-ink">Tell me what to fix or improve</h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Messages go to Siddhants700@gmail.com. Use this for bugs, suggestions, or anything confusing in the flow.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Name</span>
          <input name="name" defaultValue={defaultName} required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Email</span>
          <input name="email" type="email" defaultValue={defaultEmail} required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="text-sm font-semibold text-slate-700">Topic</span>
        <input name="topic" placeholder="Resume generation, job search, UI issue, account help..." required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>

      <label className="mt-4 block">
        <span className="text-sm font-semibold text-slate-700">What happened?</span>
        <textarea name="body" rows={7} placeholder="Write the issue or idea. Screenshots, steps, and expected behavior help a lot." required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
      </label>

      <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
        <input name="contactMe" type="checkbox" className="mt-1 h-4 w-4 rounded border-line text-brand" />
        <span>Contact me about this message</span>
      </label>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button disabled={sending} className="focus-ring inline-flex items-center gap-2 rounded-md bg-[#13231f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
          <Send aria-hidden="true" className="h-4 w-4" />
          {sending ? "Sending..." : "Send feedback"}
        </button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}
