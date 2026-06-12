"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type FieldConfig = {
  profileKey: string;
  label: string;
  type?: "text" | "number";
  placeholder?: string;
};

const supportedFields: Record<string, FieldConfig> = {
  phone: { profileKey: "phone", label: "Phone", placeholder: "+1 555 555 5555" },
  location: { profileKey: "location", label: "Location", placeholder: "City, State" },
  current_title: { profileKey: "current_title", label: "Current title", placeholder: "Senior Analyst" },
  total_experience: { profileKey: "years_of_experience", label: "Years of experience", type: "number", placeholder: "6" },
  work_authorization: { profileKey: "work_authorization", label: "Work authorization", placeholder: "Authorized to work in the U.S." },
  visa_sponsorship: { profileKey: "visa_status", label: "Visa / sponsorship status", placeholder: "No sponsorship required" },
  expected_salary: { profileKey: "expected_salary", label: "Expected salary", placeholder: "Negotiable" },
  notice_period: { profileKey: "notice_period", label: "Notice period", placeholder: "2 weeks" },
  remote_preference: { profileKey: "remote_preference", label: "Remote preference", placeholder: "Remote, hybrid, or onsite" }
};

function prettyField(field: string) {
  return field.replace(/_/g, " ");
}

export function AutopilotMissingInfoForm({ fields }: { fields: string[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const uniqueFields = useMemo(() => [...new Set(fields)], [fields]);
  const supported = uniqueFields.map((field) => [field, supportedFields[field]] as const).filter(([, config]) => Boolean(config));
  const unsupported = uniqueFields.filter((field) => !supportedFields[field]);

  if (!uniqueFields.length) return null;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};

    supported.forEach(([field, config]) => {
      const value = form.get(field);
      if (value === null || String(value).trim() === "") return;
      payload[config.profileKey] = config.type === "number" ? Number(value) : String(value);
    });

    if (!Object.keys(payload).length) {
      setMessage("Add at least one value to save.");
      return;
    }

    const response = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Saved. The queue will update in a moment." : data.error ?? "Could not save details.");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-800">Fill missing info here</p>
      {supported.length ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {supported.map(([field, config]) => (
            <label key={field} className="block">
              <span className="text-xs font-semibold capitalize text-slate-700">{config.label}</span>
              <input
                name={field}
                type={config.type ?? "text"}
                min={config.type === "number" ? 0 : undefined}
                max={config.type === "number" ? 60 : undefined}
                placeholder={config.placeholder}
                className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink"
              />
            </label>
          ))}
        </div>
      ) : null}
      {unsupported.length ? (
        <p className="mt-3 text-xs leading-5 text-amber-900">
          Finish these in Profile or Drafts: {unsupported.map(prettyField).join(", ")}.
        </p>
      ) : null}
      {supported.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="focus-ring rounded-md bg-[#1d1d1f] px-3 py-2 text-xs font-semibold text-white hover:bg-black">Save to profile</button>
          {message ? <p className="text-xs text-slate-700">{message}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
