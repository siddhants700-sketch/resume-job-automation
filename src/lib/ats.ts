import { keywordTokens, normalizeToken, unique } from "@/lib/text";

const knownSkillTerms = [
  "typescript",
  "javascript",
  "react",
  "next.js",
  "node.js",
  "postgresql",
  "prisma",
  "python",
  "java",
  "aws",
  "azure",
  "gcp",
  "docker",
  "kubernetes",
  "terraform",
  "graphql",
  "rest",
  "sql",
  "redis",
  "workflow automation",
  "api",
  "security",
  "rbac",
  "analytics",
  "saas",
  "machine learning",
  "data pipeline",
  "ci/cd",
  "product collaboration"
];

const weakKeywordTerms = new Set([
  "senior",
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

export function hasPlaceholderJobDescription(description: string) {
  return /open the source page to review the complete job description before selecting/i.test(description);
}

export type AtsProfile = {
  profile?: {
    desired_title?: string | null;
    current_title?: string | null;
    profession?: string | null;
    years_of_experience?: number | null;
    summary?: string | null;
    target_industries?: string[];
    top_achievements?: string[];
  } | null;
  skills: { name: string; category?: string | null }[];
  workExperience: {
    job_title: string;
    industry?: string | null;
    responsibilities: string[];
    achievements: string[];
    tools_used: string[];
  }[];
  education: { degree: string; field_of_study?: string | null }[];
  certifications: { name: string }[];
};

export type AtsJob = {
  job_title: string;
  description: string;
  requirements: string[];
  preferred_qualifications?: string[];
  remote_type?: string | null;
};

export type AtsReport = {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  addedKeywords: string[];
  requiredMatches: string[];
  preferredMatches: string[];
  recommendations: string[];
  summary: string;
  breakdown: Record<string, number>;
};

function profileSearchText(profile: AtsProfile) {
  const pieces = [
    profile.profile?.desired_title,
    profile.profile?.current_title,
    profile.profile?.profession,
    profile.profile?.summary,
    ...(profile.profile?.target_industries ?? []),
    ...(profile.profile?.top_achievements ?? []),
    ...profile.skills.map((skill) => `${skill.name} ${skill.category ?? ""}`),
    ...profile.workExperience.flatMap((experience) => [
      experience.job_title,
      experience.industry,
      ...experience.responsibilities,
      ...experience.achievements,
      ...experience.tools_used
    ]),
    ...profile.education.flatMap((education) => [education.degree, education.field_of_study]),
    ...profile.certifications.map((certification) => certification.name)
  ];

  return pieces.filter(Boolean).join(" ").toLowerCase();
}

function termMatches(text: string, term: string) {
  const normalized = normalizeToken(term);
  if (!normalized) return false;
  return text.includes(normalized) || text.includes(term.toLowerCase());
}

function ratio(matches: number, total: number) {
  if (total === 0) return 1;
  return matches / total;
}

function extractYears(description: string) {
  const matches = [...description.matchAll(/(\d+)\+?\s*(?:years|yrs)/gi)].map((match) => Number(match[1]));
  return matches.length ? Math.min(...matches) : null;
}

function keywordAllowed(term: string) {
  const normalized = term.toLowerCase().trim();
  return normalized.length >= 3 && !weakKeywordTerms.has(normalized);
}

export function extractImportantKeywords(job: AtsJob) {
  const explicitTerms = [...job.requirements, ...(job.preferred_qualifications ?? [])].filter(keywordAllowed);
  const corpusMatches = knownSkillTerms.filter((term) => job.description.toLowerCase().includes(term));
  const descriptionTokens = hasPlaceholderJobDescription(job.description) ? [] : keywordTokens(job.description).slice(0, 35).filter(keywordAllowed);
  return unique([...explicitTerms, ...corpusMatches, ...descriptionTokens]).slice(0, 40);
}

export function scoreAtsMatch(profile: AtsProfile, job: AtsJob): AtsReport {
  const searchText = profileSearchText(profile);
  const required = unique(job.requirements.filter(keywordAllowed));
  const preferred = unique((job.preferred_qualifications ?? []).filter(keywordAllowed));
  const importantKeywords = extractImportantKeywords(job);
  const requiredMatches = required.filter((term) => termMatches(searchText, term));
  const preferredMatches = preferred.filter((term) => termMatches(searchText, term));
  const matchedKeywords = importantKeywords.filter((term) => termMatches(searchText, term));
  const missingKeywords = importantKeywords.filter((term) => !termMatches(searchText, term)).slice(0, 12);
  const yearsRequired = extractYears(job.description);
  const yearsExperience = profile.profile?.years_of_experience ?? 0;
  const titleTokens = keywordTokens(job.job_title);
  const titleMatches = titleTokens.filter((token) => termMatches(searchText, token)).length;
  const hasMeasurableAchievements = profile.workExperience.some((experience) =>
    experience.achievements.some((achievement) => /\d|%|\$|reduced|improved|increased|launched/i.test(achievement))
  );
  const educationMentioned = /\b(degree|bachelor|master|phd|computer science|education)\b/i.test(job.description);
  const hasEducation = profile.education.length > 0;
  const industryMatches = (profile.profile?.target_industries ?? []).some((industry) =>
    job.description.toLowerCase().includes(industry.toLowerCase())
  );

  const breakdown = {
    title: Math.round(ratio(titleMatches, Math.max(titleTokens.length, 1)) * 14),
    requiredSkills: Math.round(ratio(requiredMatches.length, required.length) * 24),
    preferredSkills: Math.round(ratio(preferredMatches.length, preferred.length) * 12),
    keywordCoverage: Math.round(ratio(matchedKeywords.length, importantKeywords.length) * 18),
    yearsExperience: yearsRequired === null || yearsExperience >= yearsRequired ? 10 : Math.round((yearsExperience / yearsRequired) * 10),
    education: !educationMentioned || hasEducation ? 6 : 0,
    industry: industryMatches ? 6 : 3,
    achievements: hasMeasurableAchievements ? 6 : 2,
    formatting: 4
  };

  const score = Math.max(0, Math.min(100, Object.values(breakdown).reduce((sum, value) => sum + value, 0)));
  const recommendations = [
    missingKeywords.length ? `Address truthful gaps around: ${missingKeywords.slice(0, 5).join(", ")}.` : "Keyword coverage is strong for this posting.",
    score < 90 ? "Review missing must-have requirements before applying; do not add skills or credentials unless they are true." : "Resume is estimated to be highly aligned for this role.",
    hasMeasurableAchievements ? "Keep quantified achievements visible near the top of each relevant role." : "Add measurable impact where accurate."
  ];

  return {
    score,
    matchedKeywords,
    missingKeywords,
    addedKeywords: matchedKeywords,
    requiredMatches,
    preferredMatches,
    recommendations,
    summary:
      score >= 90
        ? "Strong estimated match. The profile aligns with the core role requirements."
        : score >= 70
          ? "Moderate estimated match. The resume can be tailored, but some gaps should be reviewed."
          : "Weak estimated match. Several must-have requirements appear missing from the profile.",
    breakdown
  };
}
