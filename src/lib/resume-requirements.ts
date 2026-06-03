type ProfileForResumeRequirements = {
  profile?: {
    phone?: string | null;
    location?: string | null;
    profession?: string | null;
    years_of_experience?: number | null;
    current_title?: string | null;
    desired_title?: string | null;
    summary?: string | null;
    top_achievements?: string[] | null;
  } | null;
  skills: { name?: string | null }[];
  workExperience: {
    company_name?: string | null;
    job_title?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    is_current?: boolean | null;
    responsibilities?: string[] | null;
    achievements?: string[] | null;
  }[];
  education: {
    school_name?: string | null;
    degree?: string | null;
  }[];
};

export type ResumeRequirementSection = {
  key: "profile" | "skills" | "experience" | "education";
  title: string;
  description: string;
  missing: string[];
};

export type ResumeRequirementDetails = {
  type: "resume_profile_required";
  title: string;
  message: string;
  sections: ResumeRequirementSection[];
};

function hasText(value?: string | null) {
  return Boolean(value?.trim());
}

function hasListValue(value?: (string | null | undefined)[] | null) {
  return Boolean(value?.some((item) => hasText(item)));
}

function hasUsableExperience(experience: ProfileForResumeRequirements["workExperience"][number]) {
  return Boolean(
    hasText(experience.company_name) &&
      hasText(experience.job_title) &&
      (hasText(experience.start_date) || hasText(experience.end_date) || experience.is_current) &&
      (hasListValue(experience.achievements) || hasListValue(experience.responsibilities))
  );
}

function hasUsableEducation(education: ProfileForResumeRequirements["education"][number]) {
  return hasText(education.school_name) && hasText(education.degree);
}

function countExperienceBullets(profile: ProfileForResumeRequirements) {
  return profile.workExperience
    .flatMap((experience) => [...(experience.achievements ?? []), ...(experience.responsibilities ?? [])])
    .filter(hasText).length;
}

export function getResumeRequirementDetails(profile: ProfileForResumeRequirements): ResumeRequirementDetails | null {
  const sections: ResumeRequirementSection[] = [];
  const profileMissing: string[] = [];

  if (!hasText(profile.profile?.phone)) profileMissing.push("phone");
  if (!hasText(profile.profile?.location)) profileMissing.push("location");
  if (!hasText(profile.profile?.current_title) && !hasText(profile.profile?.profession)) profileMissing.push("current title");
  if (profile.profile?.years_of_experience === null || profile.profile?.years_of_experience === undefined) profileMissing.push("years of experience");
  if (!hasText(profile.profile?.summary) && !hasListValue(profile.profile?.top_achievements)) profileMissing.push("career summary or top achievements");

  if (profileMissing.length) {
    sections.push({
      key: "profile",
      title: "Contact and target role",
      description: "These fields appear in the resume header and summary.",
      missing: profileMissing
    });
  }

  if (profile.skills.filter((skill) => hasText(skill.name)).length < 5) {
    sections.push({
      key: "skills",
      title: "Skills",
      description: "Add at least five real skills, tools, platforms, or domain strengths.",
      missing: ["at least 5 skills"]
    });
  }

  const experienceMissing: string[] = [];
  if (!profile.workExperience.some(hasUsableExperience)) {
    experienceMissing.push("company", "job title", "dates", "responsibility or achievement");
  }
  if (countExperienceBullets(profile) < 7) {
    experienceMissing.push("at least 7 responsibility or achievement lines");
  }
  if (experienceMissing.length) {
    sections.push({
      key: "experience",
      title: "Work experience",
      description: "Add verified role details and enough real bullet points to build a full one-page resume.",
      missing: [...new Set(experienceMissing)]
    });
  }

  if (!profile.education.some(hasUsableEducation)) {
    sections.push({
      key: "education",
      title: "Education",
      description: "Add your verified school and degree/certificate/program so the resume does not use placeholders.",
      missing: ["school", "degree or program"]
    });
  }

  if (!sections.length) return null;

  return {
    type: "resume_profile_required",
    title: "Complete resume details",
    message: "CareerPilot needs these verified details before it can generate a truthful resume.",
    sections
  };
}
