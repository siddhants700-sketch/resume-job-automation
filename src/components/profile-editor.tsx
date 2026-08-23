"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Paperclip, Sparkles } from "lucide-react";
import { LocationAutocompleteInput } from "@/components/location-autocomplete-input";
import { normalizeLocation } from "@/lib/locations";

type ProfileBundle = {
  user: { full_name: string; email: string };
  profile?: Record<string, any> | null;
  skills: any[];
  workExperience: any[];
  education: any[];
  projects: any[];
  certifications: any[];
};

type ImportedSuggestion = {
  profile?: Record<string, any>;
  skills?: string[];
  workExperience?: any[];
  education?: any[];
  certifications?: any[];
  warnings?: string[];
};

type DraftProfile = Record<string, string | boolean>;

const PROFILE_FORM_COLLAPSED_KEY = "careerpilot.profileFormCollapsed";

const fieldConfigs = [
  { name: "full_name", label: "Full name", placeholder: "Siddhant Singh", help: "Your resume header name." },
  { name: "phone", label: "Phone", placeholder: "+1 312 555 0199", type: "tel", pattern: "[+()0-9 .-]{7,24}", help: "Use a real phone number with country code if possible." },
  { name: "location", label: "Location", placeholder: "Chicago, IL", help: "City, state/country you want shown on applications." },
  { name: "profession", label: "Current profession", placeholder: "Information Security / IT Audit", help: "Broad field or function." },
  { name: "current_title", label: "Current title", placeholder: "Senior IT Risk Consultant", help: "Your current or most recent job title." },
  { name: "desired_title", label: "Target title", placeholder: "IT Audit Manager", help: "The title you want the resume to target." },
  { name: "linkedin_url", label: "LinkedIn", placeholder: "https://www.linkedin.com/in/your-name", type: "url", help: "Paste the full LinkedIn profile link. Random text will be rejected." },
  { name: "portfolio_url", label: "Portfolio", placeholder: "https://yourportfolio.com", type: "url", help: "Optional website, portfolio, or personal page." },
  { name: "github_url", label: "GitHub", placeholder: "https://github.com/username", type: "url", help: "Optional GitHub profile link." },
  { name: "work_authorization", label: "Work authorization", placeholder: "Authorized to work in the US", help: "Example: US citizen, Green Card, H-1B, OPT, etc." },
  { name: "visa_status", label: "Visa status", placeholder: "No sponsorship needed", help: "Mention sponsorship needs if applicable." },
  { name: "notice_period", label: "Notice period", placeholder: "2 weeks / Immediately available", help: "How soon you can start." },
  { name: "expected_salary", label: "Expected salary", placeholder: "$120,000 base / Open", help: "Optional compensation expectation." },
  { name: "remote_preference", label: "Remote preference", placeholder: "Remote, hybrid, or onsite", help: "Your preferred working model." },
  { name: "resume_style", label: "Resume style", placeholder: "ATS-focused, concise, leadership-heavy", help: "Tell the AI the tone/layout to prefer. Example: ATS-focused one-page, executive, technical, or consulting style." }
];

const textareaConfigs = [
  { name: "summary", label: "Career summary", placeholder: "3-5 lines about your background, domain strengths, years of experience, and the work you want next." },
  { name: "preferred_locations", label: "Preferred locations", placeholder: "Chicago, IL\nRemote\nNew York, NY" },
  { name: "target_industries", label: "Target industries", placeholder: "Financial services\nTechnology\nConsulting" },
  { name: "target_company_types", label: "Target company types", placeholder: "Big 4\nFortune 500\nNon-profit\nStartups" },
  { name: "top_achievements", label: "Top achievements", placeholder: "Led SOX control testing for 40+ applications\nReduced manual audit prep by 30%\nBuilt Power BI dashboard for leadership reporting" }
];

function listValue(value?: string[]) {
  return Array.isArray(value) ? value.join("\n") : "";
}

function toList(form: FormData, key: string) {
  return String(form.get(key) ?? "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toLocationList(form: FormData, key: string) {
  return toList(form, key).map(normalizeLocation);
}

function valueOf(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function initialDraft(bundle: ProfileBundle): DraftProfile {
  const profile = bundle.profile ?? {};
  return {
    full_name: bundle.user.full_name,
    phone: valueOf(profile.phone),
    location: valueOf(profile.location),
    profession: valueOf(profile.profession),
    years_of_experience: valueOf(profile.years_of_experience ?? 0),
    current_title: valueOf(profile.current_title),
    desired_title: valueOf(profile.desired_title),
    summary: valueOf(profile.summary),
    linkedin_url: valueOf(profile.linkedin_url),
    portfolio_url: valueOf(profile.portfolio_url),
    github_url: valueOf(profile.github_url),
    work_authorization: valueOf(profile.work_authorization),
    visa_status: valueOf(profile.visa_status),
    notice_period: valueOf(profile.notice_period),
    expected_salary: valueOf(profile.expected_salary),
    remote_preference: valueOf(profile.remote_preference),
    resume_style: valueOf(profile.resume_style),
    preferred_locations: listValue(profile.preferred_locations),
    target_industries: listValue(profile.target_industries),
    target_company_types: listValue(profile.target_company_types),
    top_achievements: listValue(profile.top_achievements),
    open_to_relocation: Boolean(profile.open_to_relocation)
  };
}

function responseMessage(data: unknown, fallback: string) {
  if (typeof data === "object" && data) {
    const body = data as { details?: unknown; error?: unknown };
    if (typeof body.details === "string") return body.details;
    if (typeof body.error === "string") return body.error;
  }
  return fallback;
}

export function ProfileEditor({ bundle }: { bundle: ProfileBundle }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<DraftProfile>(() => initialDraft(bundle));
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<ImportedSuggestion | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileCollapsed, setProfileCollapsed] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(PROFILE_FORM_COLLAPSED_KEY) === "true") setProfileCollapsed(true);
  }, []);

  function openProfileForm() {
    window.localStorage.removeItem(PROFILE_FORM_COLLAPSED_KEY);
    setProfileCollapsed(false);
  }

  function collapseProfileForm() {
    window.localStorage.setItem(PROFILE_FORM_COLLAPSED_KEY, "true");
    setProfileCollapsed(true);
  }

  function setDraftValue(name: string, value: string | boolean) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  async function postJson(endpoint: string, payload: unknown) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(responseMessage(data, "Save failed"));
  }

  async function saveImportedRelated(importedData: ImportedSuggestion) {
    const skills = importedData.skills ?? [];
    const experience = importedData.workExperience ?? [];
    const education = importedData.education ?? [];
    const certifications = importedData.certifications ?? [];

    await Promise.all([
      ...skills.map((name) => postJson("/api/profile/skills", { name })),
      ...experience.map((item) => postJson("/api/profile/experience", item)),
      ...education.map((item) => postJson("/api/profile/education", item)),
      ...certifications.map((item) => postJson("/api/profile/certifications", item))
    ]);

    const parts = [
      skills.length ? `${skills.length} skills` : "",
      experience.length ? `${experience.length} experience item${experience.length === 1 ? "" : "s"}` : "",
      education.length ? `${education.length} education item${education.length === 1 ? "" : "s"}` : "",
      certifications.length ? `${certifications.length} certification${certifications.length === 1 ? "" : "s"}` : ""
    ].filter(Boolean);
    return parts.length ? ` Also saved ${parts.join(", ")} from the AI import.` : "";
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      full_name: String(form.get("full_name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      location: normalizeLocation(String(form.get("location") ?? "")),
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
      preferred_locations: toLocationList(form, "preferred_locations"),
      target_industries: toList(form, "target_industries"),
      target_company_types: toList(form, "target_company_types"),
      top_achievements: toList(form, "top_achievements")
    };

    const response = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(responseMessage(data, "Profile save failed"));
      return;
    }

    try {
      const importedMessage = imported ? await saveImportedRelated(imported) : "";
      setImported(null);
      setMessage(`Profile saved.${importedMessage}`);
      setProfileSaved(true);
      collapseProfileForm();
    } catch (error) {
      setMessage(error instanceof Error ? `Profile saved, but imported resume details need review: ${error.message}` : "Profile saved, but imported resume details need review.");
      setProfileSaved(true);
      collapseProfileForm();
    }
    router.refresh();
  }

  async function importResume(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setImporting(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const response = await fetch("/api/profile/import-resume", { method: "POST", body: formData });
    const data = await response.json().catch(() => ({}));
    setImporting(false);
    if (!response.ok) {
      setMessage(responseMessage(data, "Resume import failed"));
      return;
    }

    const importedData = data.imported as ImportedSuggestion;
    setImported(importedData);
    setDraft((current) => {
      const next = { ...current };
      Object.entries(importedData.profile ?? {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        if (Array.isArray(value)) next[key] = value.join("\n");
        else next[key] = String(value);
      });
      return next;
    });
    const relatedCount = (importedData.skills?.length ?? 0) + (importedData.workExperience?.length ?? 0) + (importedData.education?.length ?? 0) + (importedData.certifications?.length ?? 0);
    setMessage(`AI filled the profile fields. Review them, then click Save Profile${relatedCount ? ` to save ${relatedCount} resume details too` : ""}.`);
    setProfileSaved(false);
    openProfileForm();
  }

  async function addQuick(endpoint: string, payload: unknown, form?: HTMLFormElement) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Saved" : responseMessage(data, "Save failed"));
    if (response.ok) form?.reset();
    router.refresh();
    return response.ok;
  }

  return (
    <div className="space-y-6">
      <form onSubmit={importResume} className="rounded-lg border border-line bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand">
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              Faster profile setup
            </p>
            <h2 className="mt-2 text-xl font-semibold text-ink">Upload a resume to prefill this page</h2>
            <p className="mt-1 max-w-4xl text-sm leading-6 text-slate-600">
              Upload PDF, DOCX, TXT, or RTF. CareerPilot uses AI to read the resume, fill this form, and save resume details after you review and click Save Profile.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center xl:max-w-[620px]">
            <label className="focus-within:ring-brand/40 flex min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-field px-3 py-2 text-sm text-slate-600 focus-within:ring-2">
              <Paperclip aria-hidden="true" className="h-4 w-4 shrink-0 text-brand" />
              <span className="sr-only">Upload resume file</span>
              <input
                name="resume"
                type="file"
                accept=".pdf,.docx,.txt,.rtf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/rtf"
                required
                className="w-full min-w-0 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
              />
            </label>
            <button disabled={importing} className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              {importing ? "Reading resume..." : "Import resume"}
            </button>
          </div>
        </div>
        {imported ? (
          <p className="mt-4 rounded-md border border-brand/20 bg-brand/10 px-3 py-2 text-sm text-brand">
            AI import is ready. Review the filled fields and click Save Profile to save profile details, skills, experience, education, and certifications.
          </p>
        ) : null}
        {imported?.warnings?.length ? <p className="mt-3 rounded-md border border-saffron/30 bg-saffron/10 px-3 py-2 text-sm text-amber-800">{imported.warnings.join(" ")}</p> : null}
      </form>

      {profileCollapsed ? (
        <section
          tabIndex={0}
          onMouseEnter={openProfileForm}
          onFocus={openProfileForm}
          className="rounded-lg border border-white/60 bg-white/72 p-5 shadow-[0_18px_55px_rgba(15,31,27,0.08)] backdrop-blur-xl"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Profile saved</p>
          <h2 className="mt-2 text-xl font-semibold text-ink">Profile details are tucked away</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Hover here to edit again, or continue to job search.</p>
          <Link href="/jobs/search" className="focus-ring mt-4 inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black">
            Next: Search jobs
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </section>
      ) : (
      <form onSubmit={saveProfile} className="rounded-lg border border-white/60 bg-white/72 p-5 shadow-[0_18px_55px_rgba(15,31,27,0.08)] backdrop-blur-xl">
        <div className="grid gap-4 md:grid-cols-2">
          {fieldConfigs.map((field) => (
            <label key={field.name} className="block">
              <span className="text-sm font-semibold text-slate-700">{field.label}</span>
              {field.name === "location" ? (
                <div className="mt-1">
                  <LocationAutocompleteInput
                    name={field.name}
                    value={String(draft[field.name] ?? "")}
                    onChange={(value) => setDraftValue(field.name, value)}
                    placeholder="Singapore, Sydney, Australia, or Remote"
                    inputClassName="focus-ring w-full rounded-md border border-line bg-white px-3 py-2"
                  />
                </div>
              ) : (
                <input
                  name={field.name}
                  type={field.type ?? "text"}
                  pattern={field.pattern}
                  placeholder={field.placeholder}
                  title={field.help}
                  value={String(draft[field.name] ?? "")}
                  onChange={(event) => setDraftValue(field.name, event.target.value)}
                  className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2"
                />
              )}
              <span className="mt-1 block text-xs leading-5 text-slate-500">{field.help}</span>
            </label>
          ))}
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">Years of experience</span>
            <input name="years_of_experience" type="number" min="0" max="60" placeholder="6" value={String(draft.years_of_experience ?? "0")} onChange={(event) => setDraftValue("years_of_experience", event.target.value)} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
            <span className="mt-1 block text-xs leading-5 text-slate-500">Used to decide one-page vs two-page resume.</span>
          </label>
          <label className="flex items-center gap-2 pt-7 text-sm font-semibold text-slate-700">
            <input name="open_to_relocation" type="checkbox" checked={Boolean(draft.open_to_relocation)} onChange={(event) => setDraftValue("open_to_relocation", event.target.checked)} className="h-4 w-4 rounded border-line text-brand" />
            Open to relocation
          </label>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {textareaConfigs.map((field) => (
            <label key={field.name} className="block">
              <span className="text-sm font-semibold text-slate-700">{field.label}</span>
              <textarea name={field.name} placeholder={field.placeholder} value={String(draft[field.name] ?? "")} onChange={(event) => setDraftValue(field.name, event.target.value)} rows={4} className="focus-ring mt-1 w-full rounded-md border border-line bg-white px-3 py-2" />
              <span className="mt-1 block text-xs leading-5 text-slate-500">Use one item per line when there are multiple values.</span>
            </label>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="focus-ring rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90">Save Profile</button>
          {profileSaved ? (
            <Link href="/jobs/search" className="focus-ring inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black">
              Next: Search jobs
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          ) : null}
          {message ? <p className="text-sm text-slate-600">{message}</p> : null}
        </div>
      </form>
      )}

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
          <input name="name" placeholder="SOX, ITGC, SQL, Power BI" required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="category" placeholder="Category, e.g. Audit, Data, Cloud" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="proficiency" placeholder="Beginner, intermediate, advanced" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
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
          <input name="school_name" placeholder="University or college name" required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="degree" placeholder="MBA, MS, BS, BCom, etc." required className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="field_of_study" placeholder="Information Systems, Finance, etc." className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="end_date" placeholder="Graduation year, e.g. 2021" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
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
          <input name="name" placeholder="CISA, CISSP, PMP, AWS, etc." required className="focus-ring mt-3 w-full rounded-md border border-line px-3 py-2" />
          <input name="issuing_organization" placeholder="ISACA, ISC2, PMI, AWS, etc." className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <input name="credential_url" type="url" placeholder="https://credential-link.com" className="focus-ring mt-2 w-full rounded-md border border-line px-3 py-2" />
          <button className="focus-ring mt-3 rounded-md bg-ink px-3 py-2 text-sm font-semibold text-white">Add Certification</button>
          <p className="mt-3 text-sm text-slate-500">{bundle.certifications.map((item) => item.name).join(", ") || "No certifications yet"}</p>
        </form>
      </div>
    </div>
  );
}
