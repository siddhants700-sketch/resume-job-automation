"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type ResumeRequirementSection = {
  key: "profile" | "skills" | "experience" | "education";
  title: string;
  description: string;
  missing: string[];
};

type ResumeRequirementDetails = {
  type: "resume_profile_required";
  title: string;
  message: string;
  sections: ResumeRequirementSection[];
};

function toList(form: FormData, key: string) {
  return String(form.get(key) ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function hasResumeRequirementDetails(value: unknown): value is ResumeRequirementDetails {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as { type?: unknown }).type === "resume_profile_required" &&
      Array.isArray((value as { sections?: unknown }).sections)
  );
}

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
  const [savingRequirements, setSavingRequirements] = useState(false);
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
          ? "/applications/review"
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

  async function saveRequirementDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requirements) return;

    const form = new FormData(event.currentTarget);
    const hasSection = (key: ResumeRequirementSection["key"]) => requirements.sections.some((section) => section.key === key);
    const profileSection = requirements.sections.find((section) => section.key === "profile");
    const profileNeeds = (field: string) => Boolean(profileSection?.missing.includes(field));
    const requests: Promise<Response>[] = [];

    if (hasSection("profile")) {
      const profilePayload: Record<string, unknown> = {};
      if (profileNeeds("phone")) profilePayload.phone = String(form.get("phone") ?? "");
      if (profileNeeds("location")) profilePayload.location = String(form.get("location") ?? "");
      if (profileNeeds("current title")) profilePayload.current_title = String(form.get("current_title") ?? "");
      if (profileNeeds("years of experience")) profilePayload.years_of_experience = Number(form.get("years_of_experience") ?? 0);
      if (profileNeeds("career summary or top achievements")) profilePayload.summary = String(form.get("summary") ?? "");
      if (Object.keys(profilePayload).length) {
        requests.push(
          fetch("/api/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profilePayload)
          })
        );
      }
    }

    if (hasSection("skills")) {
      const skills = toList(form, "skills");
      if (!skills.length) {
        setMessage("Add at least one skill before continuing.");
        return;
      }
      skills.forEach((skill) => {
        requests.push(
          fetch("/api/profile/skills", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: skill })
          })
        );
      });
    }

    if (hasSection("experience")) {
      const responsibilities = toList(form, "experience_responsibilities");
      const achievements = toList(form, "experience_achievements");
      if (!responsibilities.length && !achievements.length) {
        setMessage("Add at least one responsibility or achievement before continuing.");
        return;
      }
      requests.push(
        fetch("/api/profile/experience", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company_name: String(form.get("experience_company_name") ?? ""),
            job_title: String(form.get("experience_job_title") ?? ""),
            location: String(form.get("experience_location") ?? ""),
            start_date: String(form.get("experience_start_date") ?? ""),
            end_date: String(form.get("experience_end_date") ?? ""),
            is_current: form.get("experience_is_current") === "on",
            responsibilities,
            achievements,
            tools_used: toList(form, "experience_tools_used")
          })
        })
      );
    }

    if (hasSection("education")) {
      requests.push(
        fetch("/api/profile/education", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            school_name: String(form.get("education_school_name") ?? ""),
            degree: String(form.get("education_degree") ?? ""),
            field_of_study: String(form.get("education_field_of_study") ?? ""),
            end_date: String(form.get("education_end_date") ?? "")
          })
        })
      );
    }

    setSavingRequirements(true);
    setMessage("");
    const responses = await Promise.all(requests);
    setSavingRequirements(false);
    if (responses.some((response) => !response.ok)) {
      setMessage("Some details could not be saved. Please check the required fields and try again.");
      return;
    }

    setRequirements(null);
    setMessage("Details saved. Generating now...");
    router.refresh();
    await run();
  }

  const profileSection = requirements?.sections.find((section) => section.key === "profile");
  const profileNeeds = (field: string) => Boolean(profileSection?.missing.includes(field));
  const requiresSection = (key: ResumeRequirementSection["key"]) => Boolean(requirements?.sections.some((section) => section.key === key));

  return (
    <div className="space-y-1">
      <button onClick={run} disabled={loading} className={`focus-ring disabled:opacity-60 ${className}`}>
        {loading ? "Working..." : label}
      </button>
      {message ? <p className="text-xs text-slate-500">{message}</p> : null}
      {requirements ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveRequirementDetails} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-5 text-left shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-ink">{requirements.title}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">{requirements.message}</p>
              </div>
              <button type="button" onClick={() => setRequirements(null)} className="focus-ring rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-slate-700">
                Cancel
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {requirements.sections.map((section) => (
                <section key={section.key} className="border-t border-line pt-4">
                  <h3 className="font-semibold text-ink">{section.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{section.description}</p>
                  <p className="mt-1 text-xs font-semibold uppercase text-slate-500">Missing: {section.missing.join(", ")}</p>
                </section>
              ))}

              {requiresSection("profile") ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {profileNeeds("phone") ? (
                    <label className="block">
                      <span className="text-sm font-semibold text-slate-700">Phone</span>
                      <input name="phone" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                    </label>
                  ) : null}
                  {profileNeeds("location") ? (
                    <label className="block">
                      <span className="text-sm font-semibold text-slate-700">Location</span>
                      <input name="location" required placeholder="City, State" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                    </label>
                  ) : null}
                  {profileNeeds("current title") ? (
                    <label className="block">
                      <span className="text-sm font-semibold text-slate-700">Current title</span>
                      <input name="current_title" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                    </label>
                  ) : null}
                  {profileNeeds("years of experience") ? (
                    <label className="block">
                      <span className="text-sm font-semibold text-slate-700">Years of experience</span>
                      <input name="years_of_experience" type="number" min="0" max="60" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                    </label>
                  ) : null}
                  {profileNeeds("career summary or top achievements") ? (
                    <label className="block md:col-span-2">
                      <span className="text-sm font-semibold text-slate-700">Career summary</span>
                      <textarea name="summary" rows={4} required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                    </label>
                  ) : null}
                </div>
              ) : null}

              {requiresSection("skills") ? (
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Skills and tools</span>
                  <textarea name="skills" rows={3} required placeholder="Risk management, SOX, SQL, Power BI, stakeholder management" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}

              {requiresSection("experience") ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Company</span>
                    <input name="experience_company_name" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Job title</span>
                    <input name="experience_job_title" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Role location</span>
                    <input name="experience_location" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Start date</span>
                    <input name="experience_start_date" required placeholder="Jan 2022" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">End date</span>
                    <input name="experience_end_date" placeholder="Present or Dec 2025" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="flex items-center gap-2 pt-7 text-sm font-semibold text-slate-700">
                    <input name="experience_is_current" type="checkbox" className="h-4 w-4 rounded border-line text-brand" />
                    Current role
                  </label>
                  <label className="block md:col-span-2">
                    <span className="text-sm font-semibold text-slate-700">Responsibilities</span>
                    <textarea name="experience_responsibilities" rows={3} placeholder="One per line" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="text-sm font-semibold text-slate-700">Achievements</span>
                    <textarea name="experience_achievements" rows={3} placeholder="One per line, with metrics when true" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="text-sm font-semibold text-slate-700">Tools used</span>
                    <textarea name="experience_tools_used" rows={2} placeholder="Excel, SQL, ServiceNow" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                </div>
              ) : null}

              {requiresSection("education") ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">School</span>
                    <input name="education_school_name" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Degree or program</span>
                    <input name="education_degree" required className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Field of study</span>
                    <input name="education_field_of_study" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Graduation year</span>
                    <input name="education_end_date" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                  </label>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button disabled={savingRequirements} className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
                {savingRequirements ? "Saving..." : "Save Details & Continue"}
              </button>
              <p className="text-sm text-slate-500">Resume generation stays blocked until these fields are saved.</p>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
