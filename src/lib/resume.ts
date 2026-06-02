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
  format: {
    targetPages: 1 | 2;
    reason: string;
    generationMode: "openai" | "deterministic_fallback";
    warning?: string;
  };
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

function targetPageCount(profile: ProfileBundle): 1 | 2 {
  return (profile.profile?.years_of_experience ?? 0) > 7 ? 2 : 1;
}

function formatReason(profile: ProfileBundle) {
  const years = profile.profile?.years_of_experience ?? 0;
  return years > 7 ? "More than 7 years of experience, targeting a 2-page resume." : "7 or fewer years of experience, targeting a 1-page resume.";
}

function pageLimits(pages: 1 | 2) {
  return pages === 1
    ? { skills: 12, experiences: 2, bullets: 3, projects: 1, certifications: 2 }
    : { skills: 18, experiences: 4, bullets: 5, projects: 3, certifications: 5 };
}

function relevantBullets(experience: ProfileBundle["workExperience"][number], keywords: string[], limit: number) {
  const allBullets = unique([...experience.achievements, ...experience.responsibilities]);
  const scored = allBullets.map((bullet) => ({
    bullet,
    score: keywords.filter((keyword) => bullet.toLowerCase().includes(keyword.toLowerCase())).length
  }));

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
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

function generateDeterministicResume(profile: ProfileBundle, job: AtsJob, warning?: string): ResumeContent {
  const ats = scoreAtsMatch(profile, job);
  const pages = targetPageCount(profile);
  const limits = pageLimits(pages);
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
    coreSkills: sortedSkills.slice(0, limits.skills),
    workExperience: profile.workExperience.slice(0, limits.experiences).map((experience) => ({
      company_name: experience.company_name,
      job_title: experience.job_title,
      dates: `${experience.start_date ?? ""}${experience.end_date ? ` - ${experience.end_date}` : experience.is_current ? " - Present" : ""}`,
      location: experience.location,
      bullets: relevantBullets(experience, ats.matchedKeywords, limits.bullets),
      tools: experience.tools_used
    })),
    projects: profile.projects.slice(0, limits.projects),
    education: profile.education,
    certifications: profile.certifications.slice(0, limits.certifications),
    format: {
      targetPages: pages,
      reason: formatReason(profile),
      generationMode: "deterministic_fallback",
      warning
    },
    ats
  };
}

function parseOpenAIText(data: unknown) {
  if (typeof data !== "object" || !data) return "";
  const record = data as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.output)) return "";

  return record.output
    .flatMap((item) => {
      if (typeof item !== "object" || !item) return [];
      const content = (item as { content?: unknown }).content;
      return Array.isArray(content) ? content : [];
    })
    .map((item) => {
      if (typeof item !== "object" || !item) return "";
      const text = (item as { text?: unknown }).text;
      return typeof text === "string" ? text : "";
    })
    .join("");
}

function normalizeAiResume(candidate: unknown, fallback: ResumeContent): ResumeContent {
  if (typeof candidate !== "object" || !candidate) return fallback;
  const value = candidate as Partial<ResumeContent>;
  const limits = pageLimits(fallback.format.targetPages);

  return {
    ...fallback,
    professionalSummary: typeof value.professionalSummary === "string" && value.professionalSummary.trim() ? value.professionalSummary.trim() : fallback.professionalSummary,
    coreSkills: Array.isArray(value.coreSkills) ? value.coreSkills.filter((skill): skill is string => typeof skill === "string").slice(0, limits.skills) : fallback.coreSkills,
    workExperience: Array.isArray(value.workExperience)
      ? value.workExperience
          .filter((experience) => typeof experience === "object" && experience)
          .slice(0, limits.experiences)
          .map((experience, index) => {
            const item = experience as Partial<ResumeContent["workExperience"][number]>;
            const base = fallback.workExperience[index];
            return {
              company_name: base?.company_name ?? String(item.company_name ?? ""),
              job_title: base?.job_title ?? String(item.job_title ?? ""),
              dates: base?.dates ?? String(item.dates ?? ""),
              location: base?.location ?? item.location,
              bullets: Array.isArray(item.bullets) ? item.bullets.filter((bullet): bullet is string => typeof bullet === "string").slice(0, limits.bullets) : base?.bullets ?? [],
              tools: base?.tools ?? []
            };
          })
      : fallback.workExperience,
    projects: fallback.projects,
    education: fallback.education,
    certifications: fallback.certifications,
    format: {
      ...fallback.format,
      generationMode: "openai",
      warning: undefined
    },
    ats: fallback.ats
  };
}

async function generateWithOpenAI(profile: ProfileBundle, job: AtsJob, fallback: ResumeContent) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return fallback;

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content:
            "You generate concise ATS-friendly resume JSON. Use only facts present in the provided profile and fallback resume. Do not invent employers, dates, credentials, tools, degrees, metrics, or contact details. Return JSON only."
        },
        {
          role: "user",
          content: JSON.stringify({
            targetPageCount: fallback.format.targetPages,
            pageRule: fallback.format.reason,
            job,
            profile,
            fallbackResume: fallback,
            expectedShape: {
              professionalSummary: "string",
              coreSkills: ["string"],
              workExperience: [{ company_name: "string", job_title: "string", dates: "string", location: "string", bullets: ["string"], tools: ["string"] }]
            }
          })
        }
      ],
      text: { format: { type: "json_object" } },
      temperature: 0.2
    })
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`OpenAI resume generation failed: ${details || response.statusText}`);
  }

  const text = parseOpenAIText(await response.json());
  if (!text) throw new Error("OpenAI resume generation returned no text.");
  return normalizeAiResume(JSON.parse(text), fallback);
}

export async function generateTailoredResume(profile: ProfileBundle, job: AtsJob): Promise<ResumeContent> {
  const fallback = generateDeterministicResume(profile, job);

  try {
    return await generateWithOpenAI(profile, job, fallback);
  } catch (error) {
    console.error("resume.openai.failed", error);
    return generateDeterministicResume(profile, job, "AI generation failed, so CareerPilot used the deterministic fallback.");
  }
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

  const pages = content.format?.targetPages ?? 1;
  const linesPerPage = 58;
  const pageLines = Array.from({ length: pages }, (_, index) => lines.slice(index * linesPerPage, (index + 1) * linesPerPage));
  const fontObjectId = 3 + pages * 2;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    `2 0 obj << /Type /Pages /Kids [${pageLines.map((_, index) => `${3 + index * 2} 0 R`).join(" ")}] /Count ${pages} >> endobj`
  ];

  pageLines.forEach((page, index) => {
    const pageObjectId = 3 + index * 2;
    const contentObjectId = pageObjectId + 1;
    const textCommands = page.map((line, lineIndex) => `72 ${750 - lineIndex * 12} Td (${escapePdfText(line)}) Tj 0 -12 Td`).join("\n");
    const stream = `BT /F1 10 Tf 0 0 Td\n${textCommands}\nET`;
    objects.push(
      `${pageObjectId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObjectId} 0 R /Resources << /Font << /F1 ${fontObjectId} 0 R >> >> >> endobj`,
      `${contentObjectId} 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`
    );
  });

  objects.push(`${fontObjectId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj`);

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
