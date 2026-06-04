"use client";

import { type FormEvent, useState } from "react";
import type { ResumeRequirementDetails, ResumeRequirementSection } from "@/lib/resume-requirements";

export type { ResumeRequirementDetails };

export function hasResumeRequirementDetails(value: unknown): value is ResumeRequirementDetails {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as { type?: unknown }).type === "resume_profile_required" &&
      Array.isArray((value as { sections?: unknown }).sections)
  );
}

function toList(form: FormData, key: string) {
  return String(form.get(key) ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ResumeRequirementsModal({
  requirements,
  onCancel,
  onSaved,
  continueLabel = "Save details & generate resume"
}: {
  requirements: ResumeRequirementDetails;
  onCancel: () => void;
  onSaved: () => Promise<void> | void;
  continueLabel?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const hasSection = (key: ResumeRequirementSection["key"]) => requirements.sections.some((section) => section.key === key);
  const profileSection = requirements.sections.find((section) => section.key === "profile");
  const profileNeeds = (field: string) => Boolean(profileSection?.missing.includes(field));

  async function saveRequirementDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload: {
      profile?: Record<string, unknown>;
      skills?: string[];
      experience?: {
        company_name: string;
        job_title: string;
        location?: string;
        start_date?: string;
        end_date?: string;
        is_current: boolean;
        responsibilities: string[];
        achievements: string[];
        tools_used: string[];
      };
      education?: {
        school_name: string;
        degree: string;
        field_of_study?: string;
        end_date?: string;
      };
    } = {};

    if (hasSection("profile")) {
      const profilePayload: Record<string, unknown> = {};
      if (profileNeeds("phone")) profilePayload.phone = String(form.get("phone") ?? "").trim();
      if (profileNeeds("location")) profilePayload.location = String(form.get("location") ?? "").trim();
      if (profileNeeds("current title")) profilePayload.current_title = String(form.get("current_title") ?? "").trim();
      if (profileNeeds("years of experience")) profilePayload.years_of_experience = Number(form.get("years_of_experience") ?? 0);
      if (profileNeeds("career summary or top achievements")) profilePayload.summary = String(form.get("summary") ?? "").trim();
      if (Object.keys(profilePayload).length) payload.profile = profilePayload;
    }

    if (hasSection("skills")) {
      const skills = toList(form, "skills");
      if (skills.length < 5) {
        setMessage("Add at least 5 real skills or tools before continuing.");
        return;
      }
      payload.skills = skills;
    }

    if (hasSection("experience")) {
      const responsibilities = toList(form, "experience_responsibilities");
      const achievements = toList(form, "experience_achievements");
      if (responsibilities.length + achievements.length < 7) {
        setMessage("Add at least 7 responsibility or achievement lines so the one-page resume has enough content.");
        return;
      }
      payload.experience = {
        company_name: String(form.get("experience_company_name") ?? "").trim(),
        job_title: String(form.get("experience_job_title") ?? "").trim(),
        location: String(form.get("experience_location") ?? "").trim(),
        start_date: String(form.get("experience_start_date") ?? "").trim(),
        end_date: String(form.get("experience_end_date") ?? "").trim(),
        is_current: form.get("experience_is_current") === "on",
        responsibilities,
        achievements,
        tools_used: toList(form, "experience_tools_used")
      };
    }

    if (hasSection("education")) {
      payload.education = {
        school_name: String(form.get("education_school_name") ?? "").trim(),
        degree: String(form.get("education_degree") ?? "").trim(),
        field_of_study: String(form.get("education_field_of_study") ?? "").trim(),
        end_date: String(form.get("education_end_date") ?? "").trim()
      };
    }

    setSaving(true);
    setMessage("");
    const response = await fetch("/api/profile/resume-details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setSaving(false);

    if (!response.ok) {
      setMessage(data.error ?? "Some details could not be saved. Please check the required fields and try again.");
      return;
    }

    await onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form onSubmit={saveRequirementDetails} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-white/70 bg-white/90 p-5 text-left shadow-[0_28px_90px_rgba(0,0,0,0.24)] backdrop-blur-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">{requirements.title}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">{requirements.message}</p>
          </div>
          <button type="button" onClick={onCancel} className="focus-ring rounded-md border border-line bg-white/80 px-3 py-1.5 text-sm font-semibold text-slate-700">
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

          {hasSection("profile") ? (
            <div className="grid gap-3 md:grid-cols-2">
              {profileNeeds("phone") ? (
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Phone</span>
                  <input name="phone" required placeholder="+1 312 555 0198" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}
              {profileNeeds("location") ? (
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Location</span>
                  <input name="location" required placeholder="Chicago, IL" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}
              {profileNeeds("current title") ? (
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Current title</span>
                  <input name="current_title" required placeholder="IT Audit Manager" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}
              {profileNeeds("years of experience") ? (
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Years of experience</span>
                  <input name="years_of_experience" type="number" min="0" max="60" required placeholder="6" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}
              {profileNeeds("career summary or top achievements") ? (
                <label className="block md:col-span-2">
                  <span className="text-sm font-semibold text-slate-700">Career summary</span>
                  <textarea name="summary" rows={4} required placeholder="2-4 truthful lines about your background, industries, tools, and strongest outcomes." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
                </label>
              ) : null}
            </div>
          ) : null}

          {hasSection("skills") ? (
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">Skills and tools</span>
              <textarea name="skills" rows={3} required placeholder="SOX, ITGC, SQL, Power BI, SAP GRC, risk assessment, stakeholder management" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              <span className="mt-1 block text-xs text-slate-500">Use commas or one item per line. Add at least 5.</span>
            </label>
          ) : null}

          {hasSection("experience") ? (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Company</span>
                <input name="experience_company_name" required placeholder="PwC" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Job title</span>
                <input name="experience_job_title" required placeholder="Manager, Technology Risk" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Role location</span>
                <input name="experience_location" placeholder="Singapore" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Start date</span>
                <input name="experience_start_date" required placeholder="Sep 2024" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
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
                <textarea name="experience_responsibilities" rows={4} placeholder="One per line. Include real scope, tools, systems, teams, or processes." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block md:col-span-2">
                <span className="text-sm font-semibold text-slate-700">Achievements</span>
                <textarea name="experience_achievements" rows={4} placeholder="One per line. Add metrics only when true." className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block md:col-span-2">
                <span className="text-sm font-semibold text-slate-700">Tools used</span>
                <textarea name="experience_tools_used" rows={2} placeholder="Excel, SQL, Power BI, SAP, ServiceNow" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
            </div>
          ) : null}

          {hasSection("education") ? (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">School</span>
                <input name="education_school_name" required placeholder="University of Mumbai" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Degree or program</span>
                <input name="education_degree" required placeholder="Bachelor of Engineering" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Field of study</span>
                <input name="education_field_of_study" placeholder="Information Technology" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Graduation year</span>
                <input name="education_end_date" placeholder="May 2019" className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink" />
              </label>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button disabled={saving} className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
            {saving ? "Saving..." : continueLabel}
          </button>
          <p className="text-sm text-slate-500">Resume generation stays blocked until these fields are saved.</p>
          {message ? <p className="w-full text-sm font-semibold text-red-700">{message}</p> : null}
        </div>
      </form>
    </div>
  );
}
