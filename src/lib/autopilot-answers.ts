import { callOpenAIJson } from "@/lib/openai";
import { getProfileBundle } from "@/lib/profile";

export type ApplicationQuestion = {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "radio" | "number";
  options?: string[];
};

export type ResolvedAnswers = {
  answers: Record<string, string>;
  source: "openai" | "deterministic" | "none";
};

type ProfileBundle = NonNullable<Awaited<ReturnType<typeof getProfileBundle>>>;

export type Applicant = {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  currentTitle: string;
  currentEmployer: string;
  yearsOfExperience: number | null;
  workAuthorization: string;
  visaStatus: string;
  expectedSalary: string;
  noticePeriod: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  openToRelocation: boolean;
  skills: string[];
  summary: string;
  experienceHighlights: string[];
  employmentCompanies: string[];
  education: { degree: string; school: string; field: string }[];
};

function buildApplicant(profile: ProfileBundle): Applicant {
  const parts = profile.user.full_name.trim().split(/\s+/).filter(Boolean);
  const p = profile.profile;
  const currentExperience = profile.workExperience.find((experience) => experience.is_current) ?? profile.workExperience[0];
  return {
    fullName: profile.user.full_name,
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
    email: profile.user.email,
    phone: p?.phone ?? "",
    location: p?.location ?? "",
    currentTitle: p?.current_title ?? currentExperience?.job_title ?? p?.desired_title ?? p?.profession ?? "",
    currentEmployer: currentExperience?.company_name ?? "",
    yearsOfExperience: p?.years_of_experience ?? null,
    workAuthorization: p?.work_authorization ?? "",
    visaStatus: p?.visa_status ?? "",
    expectedSalary: p?.expected_salary ?? "",
    noticePeriod: p?.notice_period ?? "",
    linkedinUrl: p?.linkedin_url ?? "",
    portfolioUrl: p?.portfolio_url ?? "",
    githubUrl: p?.github_url ?? "",
    openToRelocation: Boolean(p?.open_to_relocation),
    skills: profile.skills.map((skill) => skill.name),
    summary: p?.summary ?? "",
    experienceHighlights: profile.workExperience
      .flatMap((experience) => [...experience.achievements, ...experience.responsibilities])
      .filter(Boolean)
      .slice(0, 12),
    employmentCompanies: profile.workExperience.map((experience) => experience.company_name).filter(Boolean),
    education: profile.education.map((entry) => ({
      degree: entry.degree,
      school: entry.school_name,
      field: entry.field_of_study ?? ""
    }))
  };
}

function norm(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function canonicalOptionText(value: string) {
  return norm(value)
    .replace(/\b(aud|sgd|usd|eur|gbp|inr|jpy|cad|hkd)\b/g, "")
    .replace(/[$€£¥]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isPlaceholderOption(value: string) {
  return /^(select|choose|please select|pick one|--|none)$/i.test(value.trim()) || !value.trim();
}

function realOptions(options: string[]) {
  return options.filter((option) => !isPlaceholderOption(option));
}

function matchOption(options: string[], wanted: string) {
  const target = norm(wanted);
  if (!target) return "";
  const canonicalTarget = canonicalOptionText(wanted);
  return (
    options.find((option) => norm(option) === target) ||
    options.find((option) => norm(option).startsWith(target) || target.startsWith(norm(option))) ||
    options.find((option) => norm(option).includes(target) || target.includes(norm(option))) ||
    options.find((option) => {
      const canonicalOption = canonicalOptionText(option);
      return canonicalOption && canonicalTarget && (canonicalOption.includes(canonicalTarget) || canonicalTarget.includes(canonicalOption));
    }) ||
    ""
  );
}

function yesNo(options: string[], wantYes: boolean) {
  const yes = options.find((option) => /^y(es)?\b/i.test(option.trim()));
  const no = options.find((option) => /^no?\b/i.test(option.trim()));
  return wantYes ? yes ?? "" : no ?? "";
}

function nonDisclosureOption(options: string[]) {
  return (
    options.find((option) => /prefer not|choose not|decline|do not wish|not disclose|rather not/i.test(option)) ||
    ""
  );
}

function optionNumber(option: string) {
  const match = option.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

// For "years of experience" dropdowns: pick the highest option the candidate
// truthfully clears, or the lowest available when they have less than all.
function numericOption(options: string[], years: number | null) {
  const numeric = options
    .map((option) => ({ option, value: optionNumber(option) }))
    .filter((entry): entry is { option: string; value: number } => entry.value !== null)
    .sort((a, b) => a.value - b.value);
  if (!numeric.length) return "";
  if (years === null) return numeric[Math.min(1, numeric.length - 1)].option;
  const clears = numeric.filter((entry) => entry.value <= years);
  return (clears.at(-1) ?? numeric[0]).option;
}

function authoritativeAuth(applicant: Applicant) {
  const text = `${applicant.workAuthorization} ${applicant.visaStatus}`;
  const positive = /citizen|permanent|green card|authorized|do not require|no sponsorship|without sponsorship|not require|pr\b/i.test(text);
  const needsSponsor = /need|require|sponsor|h-?1b|visa|work permit/i.test(text) && !positive;
  return { positive, needsSponsor };
}

function hasExplicitWorkAuthFact(applicant: Applicant) {
  return Boolean(norm(`${applicant.workAuthorization} ${applicant.visaStatus}`));
}

function jobText(job: { title?: string; company?: string; description?: string; location?: string }) {
  return norm(`${job.title ?? ""} ${job.company ?? ""} ${job.location ?? ""} ${job.description ?? ""}`);
}

function hasAustraliaContext(
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string }
) {
  return /\baustralia\b|\bsydney\b|\bmelbourne\b|\bbrisbane\b|\bperth\b|\badelaide\b|\bcanberra\b|\bau\b/.test(
    `${jobText(job)} ${norm(applicant.location)}`
  );
}

function isSalaryQuestion(label: string) {
  return /salary|compensation|expected pay|desired pay|pay expectation|ctc/.test(label);
}

function isNoticeQuestion(label: string) {
  return /notice period|when.*start|availab/.test(label);
}

function isWorkAuthorizationQuestion(label: string) {
  return /authori|legally.*work|eligible.*work|right to work|work permit/.test(label);
}

function isSponsorshipQuestion(label: string) {
  return /sponsor|sponsorship|employment visa/.test(label);
}

function isEducationQuestion(label: string) {
  return /highest.*education|education.*completed|highest.*degree|degree.*completed|education level/.test(label);
}

function isPriorEmployerQuestion(label: string) {
  return /worked.*(?:for|at)|previously.*employ|previous employee|former employee|current.*employee|related to/.test(label);
}

function isCareerReturnerQuestion(label: string) {
  return /career returner|career break|break for 12 months|12 months plus/.test(label);
}

function isProtectedStructuredQuestion(question: ApplicationQuestion) {
  const label = norm(question.label);
  return (
    isSalaryQuestion(label) ||
    isNoticeQuestion(label) ||
    isWorkAuthorizationQuestion(label) ||
    isSponsorshipQuestion(label) ||
    isEducationQuestion(label) ||
    isPriorEmployerQuestion(label) ||
    isCareerReturnerQuestion(label)
  );
}

function marketSalaryExpectation(applicant: Applicant, job: { title?: string; company?: string; description?: string; location?: string }) {
  if (applicant.expectedSalary) return applicant.expectedSalary;
  const text = jobText(job);
  const applicantText = norm(`${applicant.location} ${applicant.currentTitle}`);
  const isSingapore = /\bsingapore\b|\bsg\b/.test(`${text} ${applicantText}`);
  const isAustralia = /\baustralia\b|\bsydney\b|\bmelbourne\b|\bbrisbane\b|\bperth\b|\badelaide\b|\bcanberra\b|\bau\b/.test(text);
  const isIndia = /\bindia\b|\bbengaluru\b|\bbangalore\b|\bmumbai\b|\bdelhi\b|\bgurgaon\b|\bhyderabad\b|\bchennai\b|\bpune\b/.test(text);
  const isTechnologyRisk = /technology risk|it audit|internal audit|external audit|information security|cyber|governance|grc|risk.*manager|audit/.test(text);
  if (isSingapore && isTechnologyRisk) return "SGD 150,000 per annum, negotiable based on total compensation and benefits.";
  if (isAustralia && isTechnologyRisk) return "AUD 150,000 - 200,000 per annum, negotiable based on total compensation and benefits.";
  if (isIndia && isTechnologyRisk) return "INR 35,00,000 per annum, negotiable based on total compensation and benefits.";
  return "Negotiable based on market range, total compensation, and benefits.";
}

function salaryExpectationForQuestion(
  question: ApplicationQuestion,
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string }
) {
  if (applicant.expectedSalary && looksLikeSalaryExpectation(applicant.expectedSalary)) return applicant.expectedSalary;
  const label = norm(question.label);
  if (/current|present|existing|last drawn|last salary/.test(label)) return "Prefer not to disclose";
  if (hasAustraliaContext(applicant, job)) {
    if (/base|excluding super|excl(?:uding)? super/.test(label)) return "AUD 150,000 - 200,000 base salary, excluding superannuation, negotiable.";
    if (/including super|incl(?:uding)? super|total remuneration|package/.test(label)) return "AUD 180,000 including superannuation, negotiable.";
  }
  return marketSalaryExpectation(applicant, job);
}

function noticeExpectation(applicant: Applicant) {
  return applicant.noticePeriod || "30 days negotiable";
}

function educationScore(text: string) {
  if (/doctor|phd|dphil/.test(text)) return 5;
  if (/master|mba|msc|m\.s\.|mtech|m\.tech/.test(text)) return 4;
  if (/bachelor|b\.s\.|bsc|b\.e\.|btech|b\.tech|engineering/.test(text)) return 3;
  if (/associate|diploma/.test(text)) return 2;
  if (/high school|secondary/.test(text)) return 1;
  return 0;
}

function highestEducation(applicant: Applicant) {
  const ranked = applicant.education
    .map((entry) => ({
      entry,
      score: educationScore(norm(`${entry.degree} ${entry.field}`))
    }))
    .sort((left, right) => right.score - left.score);
  const best = ranked[0]?.entry;
  if (!best) return "";
  return [best.degree, best.field ? `in ${best.field}` : ""].filter(Boolean).join(" ");
}

function educationAnswer(question: ApplicationQuestion, applicant: Applicant) {
  const value = highestEducation(applicant);
  if (question.type !== "select" && question.type !== "radio") return value || "Bachelor's degree";
  const options = question.options ?? [];
  const text = norm(value);
  const targets = [
    text.includes("doctor") || text.includes("phd") ? "Doctorate" : "",
    text.includes("master") || text.includes("mba") ? "Master's Degree" : "",
    text.includes("bachelor") || text.includes("engineering") ? "Bachelor's Degree" : "",
    value
  ].filter(Boolean);
  for (const target of targets) {
    const match = matchOption(options, target);
    if (match) return match;
  }
  return realOptions(options)[0] || options[0] || "";
}

function candidateHistoryText(applicant: Applicant) {
  return norm([
    applicant.currentEmployer,
    ...applicant.employmentCompanies,
    applicant.summary,
    ...applicant.experienceHighlights
  ].join(" "));
}

function hasWorkedForTarget(applicant: Applicant, label: string, job: { company?: string }) {
  const history = candidateHistoryText(applicant);
  if (!history) return false;
  if (/pricewaterhouse|pwc/.test(label)) return /pricewaterhouse|pwc/.test(history);
  const explicit = label.match(/worked\s+(?:for|at)\s+([^?.,;]+)/);
  const target = norm(explicit?.[1] || job.company || "").replace(/[^a-z0-9]+/g, " ").trim();
  if (!target || /company|employer|organization|organisation/.test(target)) return false;
  const candidates = [target, ...target.split(/\s+/).filter((part) => part.length > 3)];
  return candidates.some((candidate) => candidate && history.includes(candidate));
}

function looksLikeSalaryExpectation(value: string) {
  const text = norm(value);
  if (/information security|professional with|supporting global|experienced in|responsible for/.test(text)) return false;
  if (text.length > 140) return false;
  const hasCurrency = /\b(sgd|usd|aud|eur|gbp|inr|jpy|cad|hkd|s\$|a\$)\b|[$€£¥]/.test(text);
  const hasSalaryUnit = /\b(per annum|annually|annual|monthly|month|pa|p\.a\.|k)\b/.test(text);
  return /\d/.test(text) && (hasCurrency || hasSalaryUnit);
}

function workAuthorizationChoice(
  question: ApplicationQuestion,
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string }
) {
  const options = question.options ?? [];
  const label = norm(question.label);
  const { positive, needsSponsor } = authoritativeAuth(applicant);
  const explicit = hasExplicitWorkAuthFact(applicant);
  const assumeSponsorNeeded = !positive && (needsSponsor || (!explicit && hasAustraliaContext(applicant, job)));
  if (isSponsorshipQuestion(label)) {
    const sponsorOption = options.find((option) => /require sponsorship|need sponsorship|will require|yes/i.test(option));
    if (assumeSponsorNeeded && sponsorOption) return sponsorOption;
    return yesNo(options, assumeSponsorNeeded) || matchOption(options, assumeSponsorNeeded ? "yes" : "no");
  }
  const sponsorAwareOption = options.find((option) => /require sponsorship|sponsorship|do not have|no.*visa|not currently authorised|not authorized/i.test(option));
  if (assumeSponsorNeeded && sponsorAwareOption) return sponsorAwareOption;
  const positiveOption = options.find((option) => /citizen|permanent resident|current visa|have.*right|authori[sz]ed/i.test(option));
  if (positive && positiveOption) return positiveOption;
  if (options.some((option) => /^no\b/i.test(option.trim())) || options.some((option) => /^y(es)?\b/i.test(option.trim()))) {
    return yesNo(options, positive && !needsSponsor) || "";
  }
  return assumeSponsorNeeded ? sponsorAwareOption || "" : positiveOption || "";
}

function workAuthorizationText(
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string }
) {
  const auth = authoritativeAuth(applicant);
  if (auth.needsSponsor) return applicant.workAuthorization || applicant.visaStatus || "I require sponsorship for employment visa status.";
  if (auth.positive) return applicant.workAuthorization || applicant.visaStatus || "Yes, I am legally authorized to work without sponsorship.";
  if (hasAustraliaContext(applicant, job)) return "No - I require employer sponsorship to work in Australia.";
  return "";
}

function canAiOverrideProtected(question: ApplicationQuestion, applicant: Applicant, value: string) {
  const label = norm(question.label);
  if (isSalaryQuestion(label) && !applicant.expectedSalary) return looksLikeSalaryExpectation(value);
  if (isSalaryQuestion(label)) return looksLikeSalaryExpectation(value);
  if (isProtectedStructuredQuestion(question)) {
    return value.length <= 160 && !/professional with|supporting global|experienced in|responsible for/.test(norm(value));
  }
  return true;
}

function deterministicAnswer(
  question: ApplicationQuestion,
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string }
): string {
  const label = norm(question.label);
  const options = question.options ?? [];
  const choices = realOptions(options);
  const isChoice = question.type === "select" || question.type === "radio";

  if (question.id === "__portal_action__" || question.id === "__portal_plan__" || /portal action planner|portal form planner/.test(label)) return "";

  if (isChoice) {
    if (isSalaryQuestion(label)) {
      const salary = salaryExpectationForQuestion(question, applicant, job);
      return matchOption(options, salary) || nonDisclosureOption(options) || choices[0] || "";
    }
    if (isNoticeQuestion(label)) return matchOption(options, noticeExpectation(applicant)) || matchOption(options, "30 days") || choices[0] || "";
    if (isSponsorshipQuestion(label) || isWorkAuthorizationQuestion(label)) return workAuthorizationChoice(question, applicant, job) || choices[0] || "";
    if (isEducationQuestion(label)) return educationAnswer(question, applicant);
    if (isPriorEmployerQuestion(label)) return yesNo(options, hasWorkedForTarget(applicant, label, job)) || choices[0] || "";
    if (isCareerReturnerQuestion(label)) return yesNo(options, false) || matchOption(options, "no");
    if (/relocat/.test(label)) return yesNo(options, applicant.openToRelocation);
    if (/agree|acknowledge|certify|consent|terms|privacy|confirm|understand/.test(label)) return yesNo(options, true) || matchOption(options, "accept") || choices[0] || "";
    if (/adjustment|reasonable accommodation|accommodation/.test(label)) return yesNo(options, false) || matchOption(options, "no") || choices[0] || "";
    if (/holiday|leave|vacation|planned absence|time off/.test(label)) return yesNo(options, false) || matchOption(options, "no") || choices[0] || "";
    if (/year|experience/.test(label)) {
      const numeric = numericOption(options, applicant.yearsOfExperience);
      if (numeric) return numeric;
    }
    if (/gender|race|ethnic|veteran|disability|hispanic|nationality/.test(label)) {
      return nonDisclosureOption(options) || choices.at(-1) || options[0] || "";
    }
    return yesNo(options, true) || choices[0] || options[0] || "";
  }

  if (/first name/.test(label)) return applicant.firstName;
  if (/last name|surname|family name/.test(label)) return applicant.lastName;
  if (/full name|legal name|^name$|your name/.test(label)) return applicant.fullName;
  if (/e-?mail/.test(label)) return applicant.email;
  if (/phone|mobile|telephone|contact number/.test(label)) return applicant.phone;
  if (/city|town|address|postal|zip|location/.test(label)) return applicant.location;
  if (/linkedin/.test(label)) return applicant.linkedinUrl;
  if (/github/.test(label)) return applicant.githubUrl;
  if (/portfolio|website|personal site/.test(label)) return applicant.portfolioUrl || applicant.linkedinUrl;
  if (isSalaryQuestion(label)) return salaryExpectationForQuestion(question, applicant, job);
  if (isSponsorshipQuestion(label)) return authoritativeAuth(applicant).needsSponsor || (!hasExplicitWorkAuthFact(applicant) && hasAustraliaContext(applicant, job)) ? "Yes" : "No";
  if (isWorkAuthorizationQuestion(label)) return workAuthorizationText(applicant, job);
  if (isNoticeQuestion(label)) return noticeExpectation(applicant);
  if (isEducationQuestion(label)) return educationAnswer(question, applicant);
  if (isPriorEmployerQuestion(label)) return hasWorkedForTarget(applicant, label, job) ? "Yes" : "No";
  if (isCareerReturnerQuestion(label)) return "No";
  if (/adjustment|reasonable accommodation|accommodation/.test(label)) return "No";
  if (/holiday|leave|vacation|planned absence|time off/.test(label)) return "No";
  if (/years? of experience|total experience|how many years/.test(label)) {
    return applicant.yearsOfExperience !== null ? String(applicant.yearsOfExperience) : "";
  }
  if (/current.*title|current.*role|job title|headline|position/.test(label)) return applicant.currentTitle;
  if (/company|employer/.test(label)) return "";
  if (/why.*(interest|apply|role|company)|motivat/.test(label)) {
    const focus = applicant.skills.slice(0, 4).join(", ") || applicant.currentTitle || "the role requirements";
    return `I am interested in ${job.title || "this role"}${job.company ? ` at ${job.company}` : ""} because it aligns with my experience in ${focus}.`;
  }
  if (/describe|explain|tell us|provide an example|relevant experience|additional information/.test(label)) {
    return applicant.experienceHighlights[0] || applicant.summary;
  }
  if (question.type === "textarea") return applicant.summary || applicant.experienceHighlights[0] || "Not applicable";
  return "";
}

function validateChoice(question: ApplicationQuestion, value: string) {
  if (question.type !== "select" && question.type !== "radio") return value;
  const options = question.options ?? [];
  return matchOption(options, value);
}

async function aiAnswers(
  applicant: Applicant,
  job: { title?: string; company?: string; description?: string; location?: string },
  questions: ApplicationQuestion[]
): Promise<Record<string, string>> {
  const needsMarketResearch =
    !applicant.expectedSalary &&
    questions.some((question) => isSalaryQuestion(norm(question.label)));
  const text = await callOpenAIJson(
    [
      {
        role: "system",
        content:
          "You fill job-application form fields for a candidate using ONLY the provided profile facts plus live market research when a salary question requires a market-standard answer. Answer every application question with the single best truthful answer instead of leaving it blank when the profile, resume, job context, or visible options support it. For select or radio questions the answer MUST be copied exactly from that question's options list. Never claim work authorization, sponsorship status, degrees, certifications, or years of experience the profile does not support. Salary/compensation answers must be a compact currency value or range, never a resume summary or biography. Notice-period answers must be short, such as '30 days negotiable'. Education answers must be the highest degree or the exact matching option. Use the summary and experience highlights only for open-ended narrative questions such as motivation or relevant experience. Special case: if the question id is __portal_action__, choose the safest next browser action from the options based only on the provided page state; prefer pause_needs_review over risky final submission when the page state is unclear. Special case: if the question id is __portal_plan__, return the answer as a compact JSON string with schema {\"actions\":[{\"kind\":\"fill|select|check|upload_resume\",\"target\":\"field id from pageState\",\"value\":\"string or boolean\",\"reason\":\"short\"}],\"nextAction\":\"submit_application|continue_application|pause_needs_review|none\",\"control\":\"optional control id from pageState\",\"reason\":\"short\"}. Use only field/control ids that exist in pageState. Set control when nextAction should click a visible Continue, Next, Review, or final Submit control. For ordinary application questions such as salary, work authorization, sponsorship, notice period, education, previous employer, and career-returner status, choose the best supported answer. Do not include actions for CAPTCHA, OTP, SSO, legal attestations, veteran/disability/race/gender/demographic questions, background-check questions, criminal-history questions, or any fact missing from the profile/resume/job context; choose pause_needs_review instead. Use upload_resume when the page has a resume/CV file input and the candidate has a generated resume. Respond as JSON: {\"answers\":{\"<id>\":\"<value>\"}}."
      },
      {
        role: "user",
        content: JSON.stringify({
          job,
          candidate: {
            fullName: applicant.fullName,
            currentTitle: applicant.currentTitle,
            yearsOfExperience: applicant.yearsOfExperience,
            workAuthorization: applicant.workAuthorization,
            visaStatus: applicant.visaStatus,
            location: applicant.location,
            expectedSalary: applicant.expectedSalary,
            noticePeriod: applicant.noticePeriod,
            openToRelocation: applicant.openToRelocation,
            skills: applicant.skills.slice(0, 40),
            summary: applicant.summary,
            experienceHighlights: applicant.experienceHighlights,
            currentEmployer: applicant.currentEmployer,
            employmentCompanies: applicant.employmentCompanies,
            education: applicant.education
          },
          questions
        })
      }
    ],
    {
      temperature: 0.1,
      timeoutMs: Number(process.env.OPENAI_ANSWER_TIMEOUT_MS ?? 9000),
      webSearch: needsMarketResearch && process.env.OPENAI_ANSWER_WEB_SEARCH !== "0"
    }
  );

  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as { answers?: Record<string, unknown> };
    const raw = parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {};
    const result: Record<string, string> = {};
    for (const [id, value] of Object.entries(raw)) {
      if (typeof value === "string" && value.trim()) result[id] = value.trim();
      else if (typeof value === "number") result[id] = String(value);
      else if (value && typeof value === "object") result[id] = JSON.stringify(value);
    }
    return result;
  } catch {
    return {};
  }
}

export async function resolveApplicationAnswers(input: {
  userId: string;
  job?: { title?: string; company?: string; description?: string; location?: string };
  questions: ApplicationQuestion[];
}): Promise<ResolvedAnswers> {
  const profile = await getProfileBundle(input.userId);
  if (!profile) return { answers: {}, source: "none" };
  const applicant = buildApplicant(profile);
  const job = input.job ?? {};
  const questions = input.questions.slice(0, 25);

  const deterministic: Record<string, string> = {};
  for (const question of questions) {
    const value = deterministicAnswer(question, applicant, job);
    if (value) deterministic[question.id] = value;
  }

  const ai = await aiAnswers(applicant, job, questions).catch((): Record<string, string> => ({}));
  const merged: Record<string, string> = {};
  let acceptedAi = false;

  for (const question of questions) {
    const candidate = ai[question.id];
    if (candidate) {
      const valid = validateChoice(question, candidate);
      if (valid && (!isProtectedStructuredQuestion(question) || canAiOverrideProtected(question, applicant, valid))) {
        merged[question.id] = valid;
        acceptedAi = true;
        continue;
      }
    }
    if (deterministic[question.id]) merged[question.id] = deterministic[question.id];
  }

  let source: ResolvedAnswers["source"] = Object.keys(merged).length ? "deterministic" : "none";
  if (acceptedAi) {
    source = "openai";
  }

  return { answers: merged, source };
}

export const __testing = {
  deterministicAnswer,
  marketSalaryExpectation,
  salaryExpectationForQuestion,
  userOwnedWorkAuthorizationChoice: workAuthorizationChoice
};
