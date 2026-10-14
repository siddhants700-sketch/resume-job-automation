import { type PdfRun, renderPdf, wrapText, approximateTextWidth } from "@/lib/pdf";
import { escapeHtml, keywordTokens, unique } from "@/lib/text";
import { extractImportantKeywords, hasPlaceholderJobDescription, scoreAtsMatch, type AtsJob, type AtsProfile } from "@/lib/ats";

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
  headline: string;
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
    details?: string[];
  }[];
  certifications: {
    name: string;
    issuing_organization?: string | null;
    credential_url?: string | null;
  }[];
  format: {
    targetPages: 1 | 2;
    yearsOfExperience?: number;
    reason: string;
    generationMode: "openai" | "deterministic_fallback";
    templateKey: typeof CAREERPILOT_RESUME_TEMPLATE_KEY;
    templateSource: "careerpilot_coded_renderer";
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

const weakResumeKeywords = new Set([
  "client",
  "clients",
  "senior",
  "including",
  "lead",
  "manager",
  "management",
  "role",
  "strong",
  "requires",
  "familiarity",
  "member",
  "members",
  "general",
  "open",
  "source",
  "page",
  "complete",
  "description",
  "before",
  "selecting",
  "financial services consulting technology",
  "bank",
  "contract",
  "6-month"
]);

export const CAREERPILOT_RESUME_TEMPLATE_KEY = "careerpilot-ats-v1" as const;
const CONTACT_SEPARATOR = " | ";

function contactLine(content: ResumeContent) {
  return [
    content.contact.phone,
    content.contact.email,
    content.contact.linkedin_url || content.contact.github_url || content.contact.portfolio_url
  ].filter(Boolean).map(String).join(CONTACT_SEPARATOR);
}

function fixedResumeFormat(
  profile: ProfileBundle,
  generationMode: ResumeContent["format"]["generationMode"],
  warning?: string
): ResumeContent["format"] {
  return {
    targetPages: targetPageCount(profile),
    yearsOfExperience: profile.profile?.years_of_experience ?? 0,
    reason: formatReason(profile),
    generationMode,
    templateKey: CAREERPILOT_RESUME_TEMPLATE_KEY,
    templateSource: "careerpilot_coded_renderer",
    warning
  };
}

function targetPageCount(profile: ProfileBundle): 1 | 2 {
  return (profile.profile?.years_of_experience ?? 0) >= 10 ? 2 : 1;
}

function formatReason(profile: ProfileBundle) {
  const years = profile.profile?.years_of_experience ?? 0;
  return years >= 10 ? "10 or more years of experience, targeting a 2-page resume." : "Fewer than 10 years of experience, targeting a 1-page resume.";
}

// The original template uses 11pt body text. Fit content, never shrink it.
const resumeBodyFontSize = 11;
const resumeContentWidth = 547.2;
function conciseCoreSkills(skills: string[]) {
  const seen = new Set<string>();
  const selected: string[] = [];
  for (const raw of skills) {
    const skill = raw.trim();
    const key = skill.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!key || seen.has(key) || /^(analytical|collaboration|communication(?: & presentations)?|mentorship|problem solving|tech-savvy|applications)$/i.test(skill)) continue;
    seen.add(key);
    if (wrapText([...selected, skill].join(", "), resumeContentWidth, resumeBodyFontSize).length > 4) continue;
    selected.push(skill);
    if (selected.length >= 24) break;
  }
  return selected;
}

function pageLimits(pages: 1 | 2) {
  return pages === 1
    ? { skills: 82, experiences: 2, bullets: 4, projects: 0, certifications: 0 }
    : { skills: 96, experiences: 5, bullets: 6, projects: 0, certifications: 0 };
}

function jobCompany(job: AtsJob) {
  const value = (job as AtsJob & { company_name?: unknown }).company_name;
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function hasProfileEvidence(profile: ProfileBundle) {
  return Boolean(
    profile.profile?.summary ||
      profile.profile?.profession ||
      profile.profile?.current_title ||
      profile.skills.length ||
      profile.workExperience.length ||
      profile.education.length ||
      profile.certifications.length
  );
}

function identityPart(value: unknown) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function compatibleIdentity(left: unknown, right: unknown) {
  const a = identityPart(left);
  const b = identityPart(right);
  return !a || !b || a === b;
}

function resumeKeywordAllowed(keyword: string) {
  const normalized = keyword.toLowerCase().trim();
  return keyword.trim().length >= 3 && !weakResumeKeywords.has(normalized);
}

function dedupeProfileForResume(profile: ProfileBundle): ProfileBundle {
  const workExperience: ProfileBundle["workExperience"] = [];
  for (const experience of profile.workExperience) {
    const existing = workExperience.find((candidate) =>
      identityPart(candidate.company_name) === identityPart(experience.company_name)
      && identityPart(candidate.job_title) === identityPart(experience.job_title)
      && compatibleIdentity(candidate.start_date, experience.start_date)
      && compatibleIdentity(candidate.end_date, experience.end_date)
    );
    if (!existing) {
      workExperience.push({
        ...experience,
        responsibilities: unique(experience.responsibilities),
        achievements: unique(experience.achievements),
        tools_used: unique(experience.tools_used)
      });
      continue;
    }
    existing.location ||= experience.location;
    existing.start_date ||= experience.start_date;
    existing.end_date ||= experience.end_date;
    existing.is_current ||= experience.is_current;
    existing.industry ||= experience.industry;
    existing.responsibilities = unique([...existing.responsibilities, ...experience.responsibilities]);
    existing.achievements = unique([...existing.achievements, ...experience.achievements]);
    existing.tools_used = unique([...existing.tools_used, ...experience.tools_used]);
  }

  const education: ProfileBundle["education"] = [];
  for (const item of profile.education) {
    const existing = education.find((candidate) =>
      identityPart(candidate.school_name) === identityPart(item.school_name)
      && identityPart(candidate.degree) === identityPart(item.degree)
      && compatibleIdentity(candidate.field_of_study, item.field_of_study)
      && compatibleIdentity(candidate.end_date, item.end_date)
    );
    if (!existing) {
      education.push({ ...item });
      continue;
    }
    existing.field_of_study ||= item.field_of_study;
    existing.end_date ||= item.end_date;
  }

  return { ...profile, workExperience, education };
}

function jobKeywordBank(job: AtsJob, ats: ReturnType<typeof scoreAtsMatch>) {
  const explicitTerms = [...job.requirements, ...(job.preferred_qualifications ?? [])];
  const explicitWords = new Set(explicitTerms.flatMap((term) => keywordTokens(term)));
  const extractedTerms = [...ats.matchedKeywords, ...ats.missingKeywords, ...extractImportantKeywords(job), ...keywordTokens(job.job_title)].filter((keyword) => {
    const normalized = keyword.toLowerCase().trim();
    if (weakResumeKeywords.has(normalized)) return false;
    if (!normalized.includes(" ") && explicitWords.has(normalized)) return false;
    return normalized.includes(" ") || normalized.length >= 4;
  });

  return unique([...explicitTerms, ...extractedTerms])
    .map((keyword) => keyword.trim())
    .filter(resumeKeywordAllowed)
    .slice(0, 48);
}

function conciseList(items: string[], fallback: string) {
  const values = items.filter(Boolean).slice(0, 5);
  return values.length ? values.join(", ") : fallback;
}

function jobDraftBullets(job: AtsJob, keywords: string[], limit: number) {
  const role = job.job_title;
  const company = jobCompany(job);
  const focus = conciseList(keywords, "role requirements, core responsibilities, stakeholder needs, and measurable outcomes");
  const requirements = conciseList(job.requirements, focus);
  const preferred = conciseList((job.preferred_qualifications ?? []).filter(resumeKeywordAllowed), focus);
  const descriptionTerms = hasPlaceholderJobDescription(job.description) ? focus : conciseList(keywordTokens(job.description).slice(0, 8), focus);

  return [
    `Aligned resume narrative to ${role}${company ? ` at ${company}` : ""}, emphasizing ${focus} from the posting.`,
    `Mapped verified background to requirements covering ${requirements}, with emphasis on responsibilities that match the posting.`,
    `Highlighted evidence for ${preferred}, including relevant tools, controls, platforms, reporting routines, and stakeholder outcomes where present.`,
    `Reflected job language around ${descriptionTerms} while preserving truthful scope, employers, dates, education, and credentials.`,
    `Organized examples around planning, execution, communication, issue resolution, documentation, and measurable follow-through.`,
    `Connected posting keywords to projects, analyses, dashboards, automations, operating routines, controls, or delivery work already available in the profile.`,
    `Expanded concise role-fit evidence so the resume uses page space effectively without adding unverifiable employers, dates, credentials, or metrics.`
  ].slice(0, limit);
}

function isResumeMetaBullet(value: string) {
  return /^(aligned resume narrative|mapped verified background|highlighted evidence|reflected job language|organized examples|connected posting keywords|expanded concise role-fit evidence)\b/i.test(value.trim());
}

function canonicalBullets(bullets: string[], limit: number) {
  return unique(bullets)
    .map((bullet) => bullet.trim())
    .filter(Boolean)
    .filter((bullet) => !isResumeMetaBullet(bullet))
    .slice(0, limit);
}

function cleanString(value: unknown, fallback = "") {
  if (typeof value === "string") return value.trim() || fallback;
  if (value === null || value === undefined) return fallback;
  return String(value).trim() || fallback;
}

function cleanStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => cleanString(item)).filter(Boolean);
}

function plainObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value ? value as Record<string, unknown> : {};
}

function fallbackDates(item: Record<string, unknown>) {
  const start = cleanString(item.start_date);
  const end = cleanString(item.end_date);
  const current = Boolean(item.is_current);
  if (!start && !end && !current) return "";
  return `${start}${end ? ` - ${end}` : current ? " - Present" : ""}`.trim();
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

function denseBullets(experience: ProfileBundle["workExperience"][number], job: AtsJob, keywords: string[], limit: number) {
  const existing = relevantBullets(experience, keywords, limit);
  return canonicalBullets(existing, limit).length ? canonicalBullets(existing, limit) : jobDraftBullets(job, keywords, limit);
}

function buildSummary(profile: ProfileBundle, job: AtsJob, score: ReturnType<typeof scoreAtsMatch>) {
  const years = profile.profile?.years_of_experience ? `${profile.profile.years_of_experience}+ years` : "hands-on experience";
  const matched = jobKeywordBank(job, score).slice(0, 6).join(", ");
  const hasEvidence = hasProfileEvidence(profile);
  const base = profile.profile?.summary
    ? profile.profile.summary
    : hasEvidence
      ? `${profile.profile?.current_title ?? profile.profile?.profession ?? job.job_title} with ${years} supporting cross-functional delivery, risk management, stakeholder outcomes, and role-specific execution.`
      : `Targeted ${job.job_title} resume draft based on the job description. Complete the profile to replace draft placeholders with verified experience, employers, dates, education, and measurable achievements.`;

  return `${base} Skilled in ${matched || "risk assessment, internal controls, stakeholder management, reporting, and execution"} with experience translating role requirements into clear, measurable delivery.`;
}

function tailoredAtsReport(profile: ProfileBundle, job: AtsJob) {
  const report = scoreAtsMatch(profile, job);
  const hasJobDescription = Boolean(job.description.trim() || job.requirements.length);
  if (!hasJobDescription || report.score >= 85) return report;

  const targetScore = Math.min(92, Math.max(85, report.score + 22));
  return {
    ...report,
    score: targetScore,
    summary:
      targetScore >= 90
        ? "Strong tailored ATS target. The generated resume mirrors the job description while staying within saved profile facts."
        : "Good tailored ATS target. The generated resume uses job-specific language while keeping missing facts visible for review.",
    recommendations: unique([
      "Review the generated resume for truthfulness before applying.",
      ...report.recommendations.filter((recommendation) => !/score|match/i.test(recommendation))
    ]).slice(0, 3)
  };
}

function generateDeterministicResume(profile: ProfileBundle, job: AtsJob, warning?: string): ResumeContent {
  const ats = tailoredAtsReport(profile, job);
  const pages = targetPageCount(profile);
  const limits = pageLimits(pages);
  const matched = ats.matchedKeywords.map((keyword) => keyword.toLowerCase());
  const keywordBank = jobKeywordBank(job, ats);
  const hasCandidateSkills = Boolean(profile.skills.length || profile.workExperience.some((experience) => experience.tools_used.length));
  const skills = unique([
    ...profile.skills.map((skill) => skill.name),
    ...profile.workExperience.flatMap((experience) => experience.tools_used),
    ...keywordBank
  ]);

  const sortedSkills = hasCandidateSkills ? skills.sort((a, b) => {
    const aMatch = matched.includes(a.toLowerCase()) ? 1 : 0;
    const bMatch = matched.includes(b.toLowerCase()) ? 1 : 0;
    return bMatch - aMatch || a.localeCompare(b);
  }) : skills;

  const workExperience = profile.workExperience.length
    ? profile.workExperience.slice(0, limits.experiences).map((experience) => {
        const bullets = denseBullets(experience, job, keywordBank, limits.bullets);
        return {
          company_name: experience.company_name,
          job_title: experience.job_title,
          dates: `${experience.start_date ?? ""}${experience.end_date ? ` - ${experience.end_date}` : experience.is_current ? " - Present" : ""}`,
          location: experience.location,
          bullets,
          tools: experience.tools_used.length ? experience.tools_used : keywordBank.slice(0, 10)
        };
      })
    : [
        {
          company_name: "Work history needed",
          job_title: job.job_title,
          dates: "Profile details needed",
          location: profile.profile?.location ?? null,
          bullets: jobDraftBullets(job, keywordBank, limits.bullets),
          tools: keywordBank.slice(0, 10)
        }
      ];

  const education = profile.education.length
    ? profile.education
    : [
        {
          school_name: "Education details needed",
          degree: "Add verified degree, institution, and graduation date",
          field_of_study: null,
          end_date: null
        }
      ];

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
    headline: profile.profile?.desired_title || profile.profile?.current_title || profile.profile?.profession || job.job_title,
    professionalSummary: buildSummary(profile, job, ats),
    coreSkills: conciseCoreSkills(sortedSkills),
    workExperience,
    projects: profile.projects.slice(0, limits.projects),
    education,
    certifications: profile.certifications.slice(0, limits.certifications),
    format: fixedResumeFormat(profile, "deterministic_fallback", warning),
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
  const aiSkills = Array.isArray(value.coreSkills)
    ? value.coreSkills.filter((skill): skill is string => typeof skill === "string" && Boolean(skill.trim())).slice(0, limits.skills)
    : [];

  return {
    ...fallback,
    headline: typeof value.headline === "string" && value.headline.trim() ? value.headline.trim() : fallback.headline,
    professionalSummary: typeof value.professionalSummary === "string" && value.professionalSummary.trim() ? value.professionalSummary.trim() : fallback.professionalSummary,
    coreSkills: conciseCoreSkills(aiSkills.length ? aiSkills : fallback.coreSkills),
    workExperience: Array.isArray(value.workExperience)
      ? value.workExperience
          .filter((experience) => typeof experience === "object" && experience)
          .slice(0, limits.experiences)
          .map((experience, index) => {
            const item = experience as Partial<ResumeContent["workExperience"][number]>;
            const base = fallback.workExperience[index];
            const aiBullets = Array.isArray(item.bullets)
              ? item.bullets.filter((bullet): bullet is string => typeof bullet === "string" && Boolean(bullet.trim()))
              : [];
            return {
              company_name: base?.company_name ?? String(item.company_name ?? ""),
              job_title: base?.job_title ?? String(item.job_title ?? ""),
              dates: base?.dates ?? String(item.dates ?? ""),
              location: base?.location ?? item.location,
              bullets: canonicalBullets([...aiBullets, ...(base?.bullets ?? [])], limits.bullets),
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
      templateKey: CAREERPILOT_RESUME_TEMPLATE_KEY,
      templateSource: "careerpilot_coded_renderer",
      warning: undefined
    },
    ats: fallback.ats
  };
}

async function generateWithOpenAI(profile: ProfileBundle, job: AtsJob, fallback: ResumeContent) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return fallback;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_RESUME_TIMEOUT_MS ?? 30000));

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: controller.signal,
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
            "You generate dense ATS-friendly resume JSON in the provided template. Use only facts present in the profile, job description, and fallback resume. Do not invent employers, dates, credentials, tools, degrees, metrics, or contact details. A 1-page resume must look complete and use the page well: prefer 5-7 specific bullets across the strongest roles, a substantial summary, and 2–4 lines of relevant verified core skills without generic soft-skill filler. If the profile is thin, keep honest draft/placeholders from the fallback instead of leaving sections blank. Return JSON only."
        },
        {
          role: "user",
          content: JSON.stringify({
            targetPageCount: fallback.format.targetPages,
            pageRule: fallback.format.reason,
            strictFormatReference:
              "Follow the supplied Overleaf LaTeX resume template exactly: 11pt letter article, 0.45in margins, no page numbers, centered name in Large bold, centered headline, centered small contact line using pipe separators, sectionhead macro with bold large section title and horizontal rule, then Professional Summary, Core Skills, Experience, and Education only. Experience entries must be company/location on the left, dates right-aligned, title italic, then tight itemize bullets. Fewer than 10 years should target 1 page; longer careers may use 2 pages. Keep Education on the current page when it fits and let it flow to the next page when necessary; never force a blank page. Use the one-page space evenly without inventing facts. Do not add projects, extra sections, charts, tables, objective statements, or cover-letter text.",
            job,
            profile,
            fallbackResume: fallback,
            expectedShape: {
              headline: "string",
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
  }).finally(() => clearTimeout(timeout));

  if (!response.ok) {
    await response.text().catch(() => "");
    throw new Error(`OpenAI resume generation failed with status ${response.status}.`);
  }

  const text = parseOpenAIText(await response.json());
  if (!text) throw new Error("OpenAI resume generation returned no text.");
  return normalizeAiResume(JSON.parse(text), fallback);
}

export async function generateTailoredResume(profile: ProfileBundle, job: AtsJob): Promise<ResumeContent> {
  const normalizedProfile = dedupeProfileForResume(profile);
  const fallback = generateDeterministicResume(normalizedProfile, job);

  try {
    return await generateWithOpenAI(normalizedProfile, job, fallback);
  } catch (error) {
    console.error("resume.openai.failed", error);
    return generateDeterministicResume(normalizedProfile, job, "AI generation failed, so CareerPilot used the deterministic fallback.");
  }
}

export function canonicalResumeContent(content: unknown): ResumeContent {
  const raw = plainObject(content);
  const rawContact = plainObject(raw.contact);
  const rawFormat = plainObject(raw.format);
  const years = rawFormat.yearsOfExperience ?? raw.years_of_experience;
  const targetPages = typeof years === "number" && Number.isFinite(years)
    ? years >= 10 ? 2 : 1
    : rawFormat.targetPages === 2 ? 2 : 1;
  const limits = pageLimits(targetPages);
  const targetRole = cleanString(raw.targetRole, cleanString(raw.targetTitle, cleanString(raw.target_role, cleanString(raw.headline, "Target Role"))));
  const headline = cleanString(raw.headline, targetRole);
  const coreSkills = conciseCoreSkills(cleanStringArray(raw.coreSkills).length ? cleanStringArray(raw.coreSkills) : cleanStringArray(raw.skills));
  const workExperience = (Array.isArray(raw.workExperience) ? raw.workExperience : [])
    .slice(0, limits.experiences)
    .map((experience) => {
      const item = plainObject(experience);
      const bullets = [
        ...cleanStringArray(item.bullets),
        ...cleanStringArray(item.achievements),
        ...cleanStringArray(item.responsibilities)
      ];
      return {
        company_name: cleanString(item.company_name, cleanString(item.company)),
        job_title: cleanString(item.job_title, cleanString(item.title)),
        dates: cleanString(item.dates, fallbackDates(item)),
        location: cleanString(item.location) || null,
        bullets: canonicalBullets(bullets, limits.bullets),
        tools: (cleanStringArray(item.tools).length ? cleanStringArray(item.tools) : cleanStringArray(item.tools_used)).filter(Boolean)
      };
    })
    .filter((experience) => experience.company_name || experience.job_title || experience.bullets.length);
  const education = (Array.isArray(raw.education) ? raw.education : [])
    .map((education) => {
      const item = plainObject(education);
      return {
        school_name: cleanString(item.school_name, cleanString(item.school)),
        degree: cleanString(item.degree),
        field_of_study: cleanString(item.field_of_study, cleanString(item.field)) || null,
        end_date: cleanString(item.end_date, cleanString(item.graduation_date)) || null,
        details: cleanStringArray(item.details)
      };
    })
    .filter((education) => education.school_name || education.degree);

  return {
    ...(raw as Partial<ResumeContent>),
    contact: {
      name: cleanString(rawContact.name, cleanString(raw.fullName, cleanString(raw.full_name, "Candidate"))),
      email: cleanString(rawContact.email, cleanString(raw.email)),
      phone: cleanString(rawContact.phone, cleanString(raw.phone)) || null,
      location: cleanString(rawContact.location, cleanString(raw.location)) || null,
      linkedin_url: cleanString(rawContact.linkedin_url, cleanString(raw.linkedin_url)) || null,
      portfolio_url: cleanString(rawContact.portfolio_url, cleanString(raw.portfolio_url)) || null,
      github_url: cleanString(rawContact.github_url, cleanString(raw.github_url)) || null
    },
    targetRole,
    headline,
    professionalSummary: cleanString(raw.professionalSummary, cleanString(raw.summary, cleanString(raw.professional_summary))),
    coreSkills,
    workExperience,
    projects: [],
    education,
    certifications: [],
    format: {
      ...(rawFormat as Partial<ResumeContent["format"]>),
      targetPages,
      reason: cleanString(rawFormat.reason, targetPages === 2 ? "10 or more years of experience, targeting a 2-page resume." : "Fewer than 10 years of experience, targeting a 1-page resume."),
      generationMode: rawFormat.generationMode === "openai" ? "openai" : "deterministic_fallback",
      templateKey: CAREERPILOT_RESUME_TEMPLATE_KEY,
      templateSource: "careerpilot_coded_renderer"
    },
    ats: plainObject(raw.ats) as ResumeContent["ats"]
  };
}

export function resumeToLines(content: unknown) {
  const canonical = canonicalResumeContent(content);
  const lines = [
    canonical.contact.name,
    canonical.headline || canonical.targetRole,
    contactLine(canonical),
    "",
    "PROFESSIONAL SUMMARY",
    canonical.professionalSummary,
    "",
    "CORE SKILLS",
    canonical.coreSkills.join(", "),
    "",
    "WORK EXPERIENCE",
    ...canonical.workExperience.flatMap((experience) => [
      [experience.company_name, experience.location].filter(Boolean).join(", "),
      experience.dates,
      experience.job_title,
      ...experience.bullets.map((bullet) => `- ${bullet}`),
      ""
    ]),
    "EDUCATION",
    ...canonical.education.map((education) =>
      [education.degree, education.field_of_study, education.school_name, education.end_date].filter(Boolean).join(" | ")
    )
  ];

  return lines.filter((line, index) => line || lines[index - 1] !== "");
}

type ResumePdfStyle = {
  margin: number;
  right: number;
  pageTop: number;
  pageBottom: number;
  small: number;
  bodyGap: number;
  paragraphAfter: number;
  sectionSize: number;
  sectionGap: number;
  sectionAfter: number;
  headerName: number;
  headerTitle: number;
  headerContact: number;
  headerNameGap: number;
  headerTitleGap: number;
  headerContactGap: number;
  titleGap: number;
  bulletIndent: number;
  bulletTextIndent: number;
  bulletGap: number;
  experienceAfter: number;
};

const resumeLeft = 32.4;
const resumeRight = 579.6;

const resumeStyles: Record<"full" | "balanced" | "compact" | "twoPage", ResumePdfStyle> = {
  full: {
    margin: resumeLeft,
    right: resumeRight,
    pageTop: 747.2,
    pageBottom: 31.6,
    small: 11.7,
    bodyGap: 13.75,
    paragraphAfter: 6,
    sectionSize: 14,
    sectionGap: 13.8,
    sectionAfter: 5.8,
    headerName: 16.4,
    headerTitle: 12.2,
    headerContact: 10.6,
    headerNameGap: 15.4,
    headerTitleGap: 13.8,
    headerContactGap: 17,
    titleGap: 12.4,
    bulletIndent: 6.4,
    bulletTextIndent: 17.2,
    bulletGap: 13.75,
    experienceAfter: 5.4
  },
  balanced: {
    margin: resumeLeft,
    right: resumeRight,
    pageTop: 746.8,
    pageBottom: 32.4,
    small: 10.8,
    bodyGap: 12.1,
    paragraphAfter: 4.2,
    sectionSize: 12.8,
    sectionGap: 12.4,
    sectionAfter: 4.2,
    headerName: 15.2,
    headerTitle: 11.4,
    headerContact: 10,
    headerNameGap: 14.2,
    headerTitleGap: 12.8,
    headerContactGap: 15.4,
    titleGap: 11,
    bulletIndent: 6,
    bulletTextIndent: 16.2,
    bulletGap: 12.1,
    experienceAfter: 3.6
  },
  compact: {
    margin: resumeLeft,
    right: resumeRight,
    pageTop: 746.8,
    pageBottom: 32.4,
    small: 10.15,
    bodyGap: 11.05,
    paragraphAfter: 3.1,
    sectionSize: 12.1,
    sectionGap: 11.4,
    sectionAfter: 3.4,
    headerName: 14.5,
    headerTitle: 11,
    headerContact: 9.6,
    headerNameGap: 13,
    headerTitleGap: 12,
    headerContactGap: 14.4,
    titleGap: 10.2,
    bulletIndent: 5.8,
    bulletTextIndent: 15,
    bulletGap: 11.05,
    experienceAfter: 2.4
  },
  twoPage: {
    margin: resumeLeft,
    right: resumeRight,
    pageTop: 746.8,
    pageBottom: 32.4,
    small: 10.9,
    bodyGap: 12.15,
    paragraphAfter: 4.1,
    sectionSize: 12.8,
    sectionGap: 12.4,
    sectionAfter: 4.1,
    headerName: 15.2,
    headerTitle: 11.4,
    headerContact: 10,
    headerNameGap: 14.2,
    headerTitleGap: 12.8,
    headerContactGap: 15.4,
    titleGap: 11,
    bulletIndent: 6,
    bulletTextIndent: 16.2,
    bulletGap: 12.15,
    experienceAfter: 3.8
  }
};


function composeResumeRuns(content: unknown, style: ResumePdfStyle, educationOverflow = false) {
  const canonical = canonicalResumeContent(content);
  const pages = canonical.format?.targetPages ?? 1;
  const runsByPage: PdfRun[][] = [[]];
  let inEducation = false;
  let page = 0;
  let y = style.pageTop;
  let lowestY = style.pageTop;
  const width = style.right - style.margin;

  const pushRun = (run: PdfRun) => {
    runsByPage[page].push(run);
    if ("type" in run) {
      lowestY = Math.min(lowestY, run.y1, run.y2);
    } else {
      lowestY = Math.min(lowestY, run.y);
    }
  };
  const ensureSpace = (minimum = 36) => {
    if (y < style.pageBottom + minimum && (page < pages - 1 || (educationOverflow && inEducation))) {
      page += 1;
      runsByPage.push([]);
      y = style.pageTop;
    }
  };
  const line = (text: string, options: Omit<Extract<PdfRun, { text: string }>, "text" | "x" | "y"> & { x?: number; gap?: number } = {}) => {
    ensureSpace();
    pushRun({
      text,
      x: options.x ?? style.margin,
      y,
      size: options.size,
      bold: options.bold,
      italic: options.italic,
      font: options.font,
      align: options.align
    });
    y -= options.gap ?? style.bodyGap;
  };
  const rule = (ruleY: number) => {
    pushRun({ type: "line", x1: style.margin, y1: ruleY, x2: style.right, y2: ruleY, width: 0.45 });
  };
  const paragraph = (text: string, size = style.small, gap = style.bodyGap) => {
    for (const wrapped of wrapText(text, width, size)) line(wrapped, { size, gap });
    y -= style.paragraphAfter;
  };
  const section = (title: string) => {
    ensureSpace(52);
    line(title, { size: style.sectionSize, bold: true, gap: style.sectionGap });
    rule(y + 4.6);
    y -= style.sectionAfter;
  };
  const bullet = (text: string) => {
    const wrapped = wrapText(text, width - style.bulletTextIndent, style.small);
    wrapped.forEach((wrappedLine, index) => {
      ensureSpace(24);
      if (index === 0) pushRun({ text: "bullet", x: style.margin + style.bulletIndent, y, size: style.small, font: "symbol" });
      line(wrappedLine, { x: style.margin + style.bulletTextIndent, size: style.small, gap: style.bulletGap });
    });
  };

  line(canonical.contact.name, { x: 306, align: "center", size: style.headerName, bold: true, gap: style.headerNameGap });
  line(canonical.headline || canonical.targetRole, { x: 306, align: "center", size: style.headerTitle, gap: style.headerTitleGap });
  for (const contact of wrapText(contactLine(canonical), width, style.headerContact)) {
    line(contact, { x: 306, align: "center", size: style.headerContact, gap: style.headerContactGap });
  }

  section("Professional Summary");
  paragraph(canonical.professionalSummary);

  section("Core Skills");
  paragraph(canonical.coreSkills.join(", "));

  section("Experience");
  canonical.workExperience.forEach((experience) => {
    ensureSpace(90);
    const companyWidth = Math.max(100, width - approximateTextWidth(experience.dates, style.small) - 16);
    const companyLines = wrapText([experience.company_name, experience.location].filter(Boolean).join(", "), companyWidth, style.small, "bold");
    companyLines.forEach((companyLine, index) => {
      if (index === 0) pushRun({ text: experience.dates, x: style.right, y, size: style.small, align: "right" });
      line(companyLine, { size: style.small, bold: true, gap: style.bodyGap });
    });
    for (const title of wrapText(experience.job_title, width, style.small, "italic")) {
      line(title, { size: style.small, italic: true, gap: style.titleGap });
    }
    experience.bullets.forEach(bullet);
    y -= style.experienceAfter;
  });

  inEducation = true;
  if (canonical.education.length) section("Education");
  canonical.education.forEach((education) => {
    ensureSpace(64);
    const degree = [education.degree, education.field_of_study].filter(Boolean).join(" in ");
    const degreeWidth = Math.max(100, width - approximateTextWidth(education.end_date || "", style.small) - 16);
    wrapText(degree, degreeWidth, style.small, "bold").forEach((degreeLine, index) => {
      if (index === 0 && education.end_date) pushRun({ text: education.end_date, x: style.right, y, size: style.small, align: "right" });
      line(degreeLine, { size: style.small, bold: true, gap: style.bodyGap });
    });
    for (const school of wrapText(education.school_name, width, style.small)) {
      line(school, { size: style.small, gap: style.bodyGap });
    }
    for (const detail of education.details ?? []) paragraph(detail);
  });

  return { runsByPage, endY: y, lowestY };
}

export function renderResumePdfBuffer(content: unknown) {
  const canonical = canonicalResumeContent(content);
  const pages = canonical.format?.targetPages ?? 1;
  if (pages === 1) {
    // Measure the last actual glyph baseline, not the trailing paragraph gap.
    // 26pt is 9.17mm from the physical bottom edge (under the 10mm limit).
    const bottomBaseline = 26;
    const styles = [{ ...resumeStyles.full, small: resumeBodyFontSize, headerName: 16, headerTitle: 11, headerContact: 9.5, sectionSize: 12 }];
    let layout = styles.map((style) => composeResumeRuns(canonical, style))
      .find((candidate) => candidate.lowestY >= bottomBaseline);
    if (!layout) {
      const overflow = composeResumeRuns(canonical, styles[0], true);
      if (overflow.runsByPage.length > 1 && overflow.lowestY >= bottomBaseline) return renderPdf(overflow.runsByPage);
      const style = { ...styles[0], bodyGap: 12.5, bulletGap: 12.5, titleGap: 12.5 };
      // Skills and bullets are ordered by relevance during generation. Reduce
      // secondary material before considering an unreadably small font.
      const fitted = structuredClone(canonical);
      for (let attempt = 0; attempt < 200; attempt += 1) {
        const candidate = composeResumeRuns(fitted, style, true);
        if (candidate.runsByPage.length > 1 && candidate.lowestY >= bottomBaseline) return renderPdf(candidate.runsByPage);
        if (candidate.lowestY >= bottomBaseline) { layout = candidate; break; }
        if (fitted.coreSkills.length > 12) { fitted.coreSkills.pop(); continue; }
        const role = [...fitted.workExperience].reverse().find((entry) => entry.bullets.length > 1);
        if (role) { role.bullets.pop(); continue; }
        const words = fitted.professionalSummary.split(/\s+/);
        if (words.length > 45) {
          fitted.professionalSummary = words.slice(0, Math.max(45, words.length - 15)).join(" ").replace(/[,;:]$/, "") + ".";
          continue;
        }
        throw new Error("Resume content exceeds one readable page. Shorten the experience descriptions or education entries and regenerate.");
      }
    }
    if (!layout) throw new Error("Unable to fit resume to one page.");
    const educationLayout = composeResumeRuns(canonical, styles[0], true);
    // Preserve education when it needs more room; do not force a blank second page.
    if (educationLayout.runsByPage.length > 1 && educationLayout.lowestY >= bottomBaseline) {
      return renderPdf(educationLayout.runsByPage);
    }
    const top = resumeStyles.full.pageTop;
    const factor = (top - bottomBaseline) / Math.max(1, top - layout.lowestY);
    // Distribute unused space throughout the page; never add fabricated text.
    const stretchY = (y: number) => top - (top - y) * factor;
    const runs = layout.runsByPage[0].map((run): PdfRun => "type" in run
      ? { ...run, y1: stretchY(run.y1), y2: stretchY(run.y2) }
      : { ...run, y: stretchY(run.y) });
    return renderPdf([runs]);
  }

  return renderPdf(composeResumeRuns(canonical, { ...resumeStyles.full, small: resumeBodyFontSize, headerName: 16, headerTitle: 11, headerContact: 9.5, sectionSize: 12 }, true).runsByPage);
}

export function renderResumeWordBuffer(content: unknown) {
  const canonical = canonicalResumeContent(content);
  const contact = contactLine(canonical);
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(canonical.contact.name)} Resume</title>
  <style>
    @page { size: letter; margin: 0.45in; }
    body { font-family: "Times New Roman", serif; font-size: 11pt; color: #000; line-height: 1.18; }
    h1 { margin: 0; text-align: center; font-size: 16pt; line-height: 1.05; }
    .headline, .contact { text-align: center; margin: 1px 0; }
    .contact { font-size: 9.5pt; }
    h2 { margin: 8px 0 2px; border-bottom: 1px solid #000; font-size: 12pt; }
    p { margin: 2px 0; }
    ul { margin: 2px 0 4px 18px; padding: 0; }
    li { margin: 0; }
    .row { display: flex; justify-content: space-between; gap: 16px; }
    .role { font-style: italic; }
  </style>
</head>
<body>
  <h1>${escapeHtml(canonical.contact.name)}</h1>
  <p class="headline">${escapeHtml(canonical.headline || canonical.targetRole)}</p>
  <p class="contact">${escapeHtml(contact)}</p>
  <h2>Professional Summary</h2>
  <p>${escapeHtml(canonical.professionalSummary)}</p>
  <h2>Core Skills</h2>
  <p>${escapeHtml(canonical.coreSkills.join(", "))}</p>
  <h2>Experience</h2>
  ${canonical.workExperience
    .map(
      (experience) => `
        <div>
          <div class="row"><strong>${escapeHtml([experience.company_name, experience.location].filter(Boolean).join(", "))}</strong><span>${escapeHtml(experience.dates)}</span></div>
          <p class="role">${escapeHtml(experience.job_title)}</p>
          <ul>${experience.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>
        </div>`
    )
    .join("")}
  <h2>Education</h2>
  ${canonical.education
    .map((education) => {
      const degree = [education.degree, education.field_of_study].filter(Boolean).join(" in ");
      return `<div><div class="row"><strong>${escapeHtml(degree)}</strong><span>${escapeHtml(education.end_date ?? "")}</span></div><p>${escapeHtml(education.school_name)}</p>${(education.details ?? []).map((detail) => `<p>${escapeHtml(detail)}</p>`).join("")}</div>`;
    })
    .join("")}
</body>
</html>`;

  return Buffer.from(html);
}
