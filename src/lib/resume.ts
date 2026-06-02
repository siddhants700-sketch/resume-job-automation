import { escapePdfText, unique } from "@/lib/text";
import { scoreAtsMatch, type AtsJob, type AtsProfile } from "@/lib/ats";

export type ResumeContent = {
  contact: {
    name: string;
    email: string;
    phone?: string | null;
    location?: string | null;
    linkedin_url?: string | null;
    portfolio_url?: string | null;
    github_url?: string | null;
  };
  targetRole: string;
  professionalSummary: string;
  coreSkills: string[];
  workExperience: {
    company_name: string;
    job_title: string;
    dates: string;
    location?: string | null;
    bullets: string[];
    tools: string[];
  }[];
  projects: {
    project_name: string;
    description?: string | null;
    technologies: string[];
    achievements: string[];
    link?: string | null;
  }[];
  education: {
    school_name: string;
    degree: string;
    field_of_study?: string | null;
    end_date?: string | null;
  }[];
  certifications: {
    name: string;
    issuing_organization?: string | null;
    credential_url?: string | null;
  }[];
  ats: ReturnType<typeof scoreAtsMatch>;
};

type ProfileBundle = Omit<AtsProfile, "workExperience" | "education" | "certifications"> & {
  user: { full_name: string; email: string };
  profile?: (AtsProfile["profile"] & {
    phone?: string | null;
    location?: string | null;
    linkedin_url?: string | null;
    portfolio_url?: string | null;
    github_url?: string | null;
  }) | null;
  workExperience: {
    company_name: string;
    job_title: string;
    location?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    is_current?: boolean;
    responsibilities: string[];
    achievements: string[];
    tools_used: string[];
    industry?: string | null;
  }[];
  projects: {
    project_name: string;
    description?: string | null;
    technologies: string[];
    achievements: string[];
    link?: string | null;
  }[];
  education: {
    school_name: string;
    degree: string;
    field_of_study?: string | null;
    end_date?: string | null;
  }[];
  certifications: {
    name: string;
    issuing_organization?: string | null;
    credential_url?: string | null;
  }[];
};

function relevantBullets(experience: ProfileBundle["workExperience"][number], keywords: string[]) {
  const allBullets = unique([...experience.achievements, ...experience.responsibilities]);
  const scored = allBullets.map((bullet) => ({
    bullet,
    score: keywords.filter((keyword) => bullet.toLowerCase().includes(keyword.toLowerCase())).length
  }));

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ bullet }) => bullet);
}

function buildSummary(profile: ProfileBundle, job: AtsJob, score: ReturnType<typeof scoreAtsMatch>) {
  const years = profile.profile?.years_of_experience ? `${profile.profile.years_of_experience}+ years` : "hands-on experience";
  const matched = score.matchedKeywords.slice(0, 5).join(", ");
  const base =
    profile.profile?.summary ??
    `${profile.profile?.current_title ?? profile.profile?.profession ?? "Professional"} with ${years} building reliable products and cross-functional workflows.`;

  return `${base} Targeting ${job.job_title} roles with relevant strengths in ${matched || "product delivery, collaboration, and execution"}.`;
}

export function generateTailoredResume(profile: ProfileBundle, job: AtsJob): ResumeContent {
  const ats = scoreAtsMatch(profile, job);
  const matched = ats.matchedKeywords.map((keyword) => keyword.toLowerCase());
  const skills = unique([
    ...profile.skills.map((skill) => skill.name),
    ...profile.workExperience.flatMap((experience) => experience.tools_used)
  ]);

  const sortedSkills = skills.sort((a, b) => {
    const aMatch = matched.includes(a.toLowerCase()) ? 1 : 0;
    const bMatch = matched.includes(b.toLowerCase()) ? 1 : 0;
    return bMatch - aMatch || a.localeCompare(b);
  });

  return {
    contact: {
      name: profile.user.full_name,
      email: profile.user.email,
      phone: profile.profile?.phone,
      location: profile.profile?.location,
      linkedin_url: profile.profile?.linkedin_url,
      portfolio_url: profile.profile?.portfolio_url,
      github_url: profile.profile?.github_url
    },
    targetRole: job.job_title,
    professionalSummary: buildSummary(profile, job, ats),
    coreSkills: sortedSkills.slice(0, 18),
    workExperience: profile.workExperience.map((experience) => ({
      company_name: experience.company_name,
      job_title: experience.job_title,
      dates: `${experience.start_date ?? ""}${experience.end_date ? ` - ${experience.end_date}` : experience.is_current ? " - Present" : ""}`,
      location: experience.location,
      bullets: relevantBullets(experience, ats.matchedKeywords),
      tools: experience.tools_used
    })),
    projects: profile.projects.slice(0, 3),
    education: profile.education,
    certifications: profile.certifications,
    ats
  };
}

export function resumeToLines(content: ResumeContent) {
  const lines = [
    content.contact.name,
    [content.contact.email, content.contact.phone, content.contact.location].filter(Boolean).join(" | "),
    [content.contact.linkedin_url, content.contact.github_url, content.contact.portfolio_url].filter(Boolean).join(" | "),
    "",
    "PROFESSIONAL SUMMARY",
    content.professionalSummary,
    "",
    "CORE SKILLS",
    content.coreSkills.join(", "),
    "",
    "WORK EXPERIENCE",
    ...content.workExperience.flatMap((experience) => [
      `${experience.job_title} | ${experience.company_name} | ${experience.location ?? ""} | ${experience.dates}`.trim(),
      ...experience.bullets.map((bullet) => `- ${bullet}`),
      experience.tools.length ? `Tools: ${experience.tools.join(", ")}` : "",
      ""
    ]),
    content.projects.length ? "PROJECTS" : "",
    ...content.projects.flatMap((project) => [
      `${project.project_name}${project.link ? ` | ${project.link}` : ""}`,
      project.description ?? "",
      ...project.achievements.map((achievement) => `- ${achievement}`),
      project.technologies.length ? `Technologies: ${project.technologies.join(", ")}` : "",
      ""
    ]),
    "EDUCATION",
    ...content.education.map((education) =>
      [education.degree, education.field_of_study, education.school_name, education.end_date].filter(Boolean).join(" | ")
    ),
    content.certifications.length ? "" : "",
    content.certifications.length ? "CERTIFICATIONS" : "",
    ...content.certifications.map((certification) =>
      [certification.name, certification.issuing_organization, certification.credential_url].filter(Boolean).join(" | ")
    )
  ];

  return lines.filter((line, index) => line || lines[index - 1] !== "");
}

export function renderResumePdfBuffer(content: ResumeContent) {
  const lines = resumeToLines(content).flatMap((line) => {
    if (line.length <= 96) return [line];
    const chunks = line.match(/.{1,96}(\s|$)/g);
    return chunks?.map((chunk) => chunk.trim()) ?? [line];
  });

  const textCommands = lines
    .slice(0, 58)
    .map((line, index) => `72 ${750 - index * 12} Td (${escapePdfText(line)}) Tj 0 -12 Td`)
    .join("\n");
  const stream = `BT /F1 10 Tf 0 0 Td\n${textCommands}\nET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj"
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${object}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n `)
    .join("\n");
  pdf += `\ntrailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf);
}
