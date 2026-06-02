"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ProfileBundle = {
  user: { full_name: string; email: string };
  profile?: Record<string, any> | null;
  skills: any[];
  workExperience: any[];
  education: any[];
  projects: any[];
  certifications: any[];
};

function listValue(value?: string[]) {
  return Array.isArray(value) ? value.join("\n") : "";
}

function toList(form: FormData, key: string) {
  return String(form.get(key) ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProfileEditor({ bundle }: { bundle: ProfileBundle }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const profile = bundle.profile ?? {};

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      full_name: String(form.get("full_name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      location: String(form.get("location") ?? ""),
      profession: String(form.get("profession") ?? ""),
      years_of_experience: Number(form.get("years_of_experience") || 0),
      current_title: String(form.get("current_title") ?? ""),
      desired_title: String(form.get("desired_title") ?? ""),
      summary: String(form.get("summary") ?? ""),
      linkedin_url: String(form.get("linkedin_url") ?? ""),
      portfolio_url: String(form.get("portfolio_url") ?? ""),
      github_url: String(form.get("github_url") ?? ""),
      work_authorization: String(form.get("work_authorization") ?? ""),
      visa_status: String(form.get("visa_status") ?? ""),
      notice_period: String(form.get("notice_period") ?? ""),
      expected_salary: String(form.get("expected_salary") ?? ""),
      remote_preference: String(form.get("remote_preference") ?? ""),
      resume_style: String(form.get("resume_style") ?? ""),
      open_to_relocation: form.get("open_to_relocation") === "on",
      preferred_locations: toList(form, "preferred_locations"),
      target_industries: toList(form, "target_industries"),
      target_company_types: toList(form, "target_company_types"),
      top_achievements: toList(form, "top_achievements")
    };

    const response = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    setMessage(response.ok ? "Profile saved" : "Profile save failed");
    router.refresh();
  }

  async function addQuick(endpoint: string, payload: unknown, form: HTMLFormElement) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    setMessage(response.ok ? "Saved" : "Save failed");
    if (response.ok) form.reset();
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={saveProfile} className="rounded-lg border border-line bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ["full_name", "Full name", bundle.user.full_name],
            ["phone", "Phone", profile.phone],
            ["location", "Location", profile.location],
            ["profession", "Current profession", profile.profession],
            ["current_title", "Current title", profile.current_title],
            ["desired_title", "Target title", profile.desired_title],
            ["linkedin_url", "LinkedIn", profile.linkedin_url],
            ["portfolio_url", "Portfolio", profile.portfolio_url],
            ["github_url", "GitHub", profile.github_url],
            ["work_authorization", "Work authorization", profile.work_authorization],
            ["visa_status", "Visa status", profile.visa_status],
            ["notice_period", "Notice period", profile.notice_period],
            ["expected_salary", "Expected salary", profile.expected_salary],
            ["remote_preference", "Remote preference", profile.remote_preference],
            ["resume_style", "Resume style", profile.resume_style]
          ].map(([name, label, value]) => (
            <label key={name} className="block">
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <input name={name} defaultValue={value ?? ""} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
            </label>
          ))}
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Years of experience</span>
            <input name="years_of_experience" type="number" min="0" defaultValue={profile.years_of_experience ?? 0} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
          </label>
          <label className="flex items-center gap-2 pt-7 text-sm font-semibold text-slate-700">
            <input name="open_to_relocation" type="checkbox" defaultChecked={Boolean(profile.open_to_relocation)} className="h-4 w-4 rounded border-line text-brand" />
            Open to relocation
          </label>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[
            ["summary", "Career summary", profile.summary],
            ["preferred_locations", "Preferred locations", listValue(profile.preferred_locations)],
            ["target_industries", "Target industries", listValue(profile.target_industries)],
            ["target_company_types", "Target company types", listValue(profile.target_company_types)],
            ["top_achievements", "Top achievements", listValue(profile.top_achievements)]
          ].map(([name, label, value]) => (
            <label key={name} className="block">
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              <textarea name={name} defaultValue={value ?? ""} rows={4} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
            </label>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90">Save Profile</button>
          {message ? <p className="text-sm text-slate-500">{message}</p> : null}
        </div>
      </form>

      <div className="grid gap-4 lg:grid-cols-3">
        <form
          className="rounded-lg border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            addQuick(
              "/api/profile/skills",
              { name: data.get("name"), category: data.get("category"), proficiency: data.get("proficiency") },
              form
            );
          }}
        >
          <h2 className="font-semibold text-ink">Skills</h2>
          <input name="name" placeholder="Skill" required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="category" placeholder="Category" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="proficiency" placeholder="Proficiency" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <button className="focus-ring mt-3 rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white">Add Skill</button>
          <p className="mt-3 text-sm text-slate-500">{bundle.skills.map((skill) => skill.name).join(", ") || "No skills yet"}</p>
        </form>

        <form
          className="rounded-lg border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            addQuick(
              "/api/profile/education",
              {
                school_name: data.get("school_name"),
                degree: data.get("degree"),
                field_of_study: data.get("field_of_study"),
                end_date: data.get("end_date")
              },
              form
            );
          }}
        >
          <h2 className="font-semibold text-ink">Education</h2>
          <input name="school_name" placeholder="School" required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="degree" placeholder="Degree" required className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="field_of_study" placeholder="Field of study" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="end_date" placeholder="Graduation year" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <button className="focus-ring mt-3 rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white">Add Education</button>
          <p className="mt-3 text-sm text-slate-500">{bundle.education.map((item) => item.school_name).join(", ") || "No education yet"}</p>
        </form>

        <form
          className="rounded-lg border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            addQuick(
              "/api/profile/certifications",
              { name: data.get("name"), issuing_organization: data.get("issuing_organization"), credential_url: data.get("credential_url") },
              form
            );
          }}
        >
          <h2 className="font-semibold text-ink">Certifications</h2>
          <input name="name" placeholder="Certification" required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="issuing_organization" placeholder="Issuer" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="credential_url" placeholder="Credential URL" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <button className="focus-ring mt-3 rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white">Add Certification</button>
          <p className="mt-3 text-sm text-slate-500">{bundle.certifications.map((item) => item.name).join(", ") || "No certifications yet"}</p>
        </form>
      </div>
    </div>
  );
}
