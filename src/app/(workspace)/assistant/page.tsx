import { ChatPanel } from "@/components/chat-panel";

export default function AssistantPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">ChatGPT Assistant</h1>
        <p className="mt-1 text-sm text-slate-600">Ask for resume wording, job-fit checks, cover-letter drafts, and application next steps.</p>
      </div>
      <ChatPanel />
    </div>
  );
}
