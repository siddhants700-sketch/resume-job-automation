"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { hasResumeRequirementDetails, ResumeRequirementsModal, type ResumeRequirementDetails } from "@/components/resume-requirements-modal";

export function ClientActionButton({
  endpoint,
  label,
  method = "POST",
  body,
  confirmText,
  successHref,
  successMessage = "Done",
  inferSuccessHref = true,
  className = "rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand/90"
}: {
  endpoint: string;
  label: string;
  method?: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  confirmText?: string;
  successHref?: string;
  successMessage?: string;
  inferSuccessHref?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [requirements, setRequirements] = useState<ResumeRequirementDetails | null>(null);

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setLoading(true);
    setMessage("");
    const response = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      if (response.status === 422 && hasResumeRequirementDetails(data.details)) {
        setRequirements(data.details);
        setMessage("");
        return;
      }
      setMessage(data.error ?? "Action failed");
      return;
    }
    setMessage(successMessage);

    const inferredHref =
      inferSuccessHref && data?.draft
        ? "/drafts"
        : inferSuccessHref && data?.application
          ? "/autopilot"
          : inferSuccessHref && data?.resume?.id
            ? `/resumes/${data.resume.id}`
            : null;
    const nextHref = successHref ?? inferredHref;
    if (nextHref) {
      router.push(nextHref);
      return;
    }

    router.refresh();
  }

  return (
    <div className="space-y-1">
      <button onClick={run} disabled={loading} className={`focus-ring disabled:opacity-60 ${className}`}>
        {loading ? "Working..." : label}
      </button>
      {message ? <p className="text-xs text-slate-500">{message}</p> : null}
      {requirements ? (
        <ResumeRequirementsModal
          requirements={requirements}
          onCancel={() => setRequirements(null)}
          onSaved={async () => {
            setRequirements(null);
            setMessage("Details saved. Generating now...");
            router.refresh();
            await run();
          }}
        />
      ) : null}
    </div>
  );
}
