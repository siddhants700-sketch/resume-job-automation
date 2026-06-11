import { type ApplicationMethod } from "@prisma/client";

export type ApplicationProfile = {
  user: { full_name: string; email: string };
  profile?: {
    phone?: string | null;
    location?: string | null;
    current_title?: string | null;
    years_of_experience?: number | null;
    expected_salary?: string | null;
    notice_period?: string | null;
    work_authorization?: string | null;
    visa_status?: string | null;
    remote_preference?: string | null;
    open_to_relocation?: boolean;
    reusable_answers?: unknown;
  } | null;
  education: { degree: string; school_name: string; field_of_study?: string | null; end_date?: string | null }[];
};

export function detectApplicationMethod(source: string, url: string): ApplicationMethod {
  const text = `${source} ${url}`.toLowerCase();
  if (text.includes("workday") || text.includes("myworkdayjobs")) return "workday";
  if (text.includes("greenhouse")) return "greenhouse";
  if (text.includes("lever")) return "lever";
  // A LinkedIn listing can use either Easy Apply or an employer portal. Stay
  // conservative until the LinkedIn job detail check confirms Easy Apply.
  if (text.includes("linkedin")) return "company_portal";
  if (text.includes("career") || text.includes("jobs")) return "company_portal";
  return "manual";
}

export function resolveApplicationMethod(
  stored: ApplicationMethod | null | undefined,
  source: string,
  url: string
): ApplicationMethod {
  if (stored && stored !== "manual") return stored;
  return detectApplicationMethod(source, url);
}

export function profileFieldMap(profile: ApplicationProfile) {
  const [firstName, ...lastParts] = profile.user.full_name.split(/\s+/);
  const education = profile.education[0];

  return {
    first_name: firstName,
    last_name: lastParts.join(" "),
    email: profile.user.email,
    phone: profile.profile?.phone,
    location: profile.profile?.location,
    current_title: profile.profile?.current_title,
    total_experience: profile.profile?.years_of_experience,
    expected_salary: profile.profile?.expected_salary,
    notice_period: profile.profile?.notice_period,
    work_authorization: profile.profile?.work_authorization,
    visa_sponsorship: profile.profile?.visa_status,
    remote_preference: profile.profile?.remote_preference,
    willing_to_relocate: profile.profile?.open_to_relocation,
    degree: education?.degree,
    school: education?.school_name,
    field_of_study: education?.field_of_study,
    graduation_year: education?.end_date
  };
}

export function requiredFieldsForMethod(method: ApplicationMethod) {
  const common = ["first_name", "last_name", "email", "phone", "work_authorization"];
  if (method === "workday") {
    return [...common, "location", "current_title", "total_experience", "degree", "school"];
  }
  if (method === "greenhouse" || method === "lever") {
    return [...common, "location"];
  }
  if (method === "easy_apply") {
    return [...common, "current_title"];
  }
  return [...common, "location"];
}

export function findMissingApplicationFields(profile: ApplicationProfile, method: ApplicationMethod) {
  const fields = profileFieldMap(profile);
  return requiredFieldsForMethod(method).filter((field) => {
    const value = fields[field as keyof typeof fields];
    return value === undefined || value === null || value === "";
  });
}

export function applicationSupportMessage(method: ApplicationMethod) {
  if (method === "manual") return "CareerPilot will try this employer page from the approved batch and move it into Applied Jobs when the runner reports success.";
  if (method === "workday") return "CareerPilot can work through this Workday flow and pause when your input is needed.";
  if (method === "easy_apply") return "CareerPilot can include this LinkedIn role in the approved batch.";
  if (method === "greenhouse" || method === "lever") return "CareerPilot can fill known fields for this form from your saved profile.";
  return "CareerPilot can try this company portal from the approved batch.";
}
