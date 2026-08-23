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

type Applicant = {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  currentTitle: string;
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
};

function buildApplicant(profile: ProfileBundle): Applicant {
  const parts = profile.user.full_name.trim().split(/\s+/).filter(Boolean);
  const p = profile.profile;
  return {
    fullName: profile.user.full_name,
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
    email: profile.user.email,
    phone: p?.phone ?? "",
    location: p?.location ?? "",
    currentTitle: p?.current_title ?? p?.desired_title ?? p?.profession ?? "",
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
      .slice(0, 12)
  };
}

function norm(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function isPlaceholderOption(value: string) {
  return /^(select|choose|please select|pick one|prefer not|--|none)/i.test(value.trim()) || !value.trim();
}

function realOptions(options: string[]) {
  return options.filter((option) => !isPlaceholderOption(option));
}

function matchOption(options: string[], wanted: string) {
  const target = norm(wanted);
  if (!target) return "";
  return (
    options.find((option) => norm(option) === target) ||
    options.find((option) => norm(option).startsWith(target) || target.startsWith(norm(option))) ||
    options.find((option) => norm(option).includes(target) || target.includes(norm(option))) ||
    ""
  );
}

function yesNo(options: string[], wantYes: boolean) {
  const yes = options.find((option) => /^y(es)?\b/i.test(option.trim()));
  const no = options.find((option) => /^no?\b/i.test(option.trim()));
  return wantYes ? yes ?? "" : no ?? "";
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

function deterministicAnswer(question: ApplicationQuestion, applicant: Applicant, job: { title?: string; company?: string }): string {
  const label = norm(question.label);
  const options = question.options ?? [];
  const choices = realOptions(options);
  const isChoice = question.type === "select" || question.type === "radio";

  if (question.id === "__portal_action__" || question.id === "__portal_plan__" || /portal action planner|portal form planner/.test(label)) return "";

  if (isChoice) {
    const { positive, needsSponsor } = authoritativeAuth(applicant);
    if (/sponsor|sponsorship/.test(label)) return yesNo(options, needsSponsor) || matchOption(options, needsSponsor ? "yes" : "no");
    if (/authori|legally.*work|eligible.*work|right to work/.test(label)) return yesNo(options, positive || !needsSponsor) || choices[0] || "";
    if (/current.*employee|previously.*employ|worked.*for|related to/.test(label)) return yesNo(options, false) || choices[0] || "";
    if (/relocat/.test(label)) return yesNo(options, applicant.openToRelocation);
    if (/agree|acknowledge|certify|consent|terms|privacy|confirm|understand/.test(label)) return yesNo(options, true) || matchOption(options, "accept") || choices[0] || "";
    if (/year|experience/.test(label)) {
      const numeric = numericOption(options, applicant.yearsOfExperience);
      if (numeric) return numeric;
    }
    if (/gender|race|ethnic|veteran|disability|hispanic/.test(label)) {
      return matchOption(options, "prefer not") || matchOption(options, "decline") || choices.at(-1) || options[0] || "";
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
  if (/salary|compensation|expected pay|desired pay|ctc/.test(label)) return applicant.expectedSalary || "Negotiable";
  if (/notice period|when.*start|availab/.test(label)) return applicant.noticePeriod || "Available immediately";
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
  profile: ProfileBundle,
  job: { title?: string; company?: string; description?: string },
  questions: ApplicationQuestion[]
): Promise<Record<string, string>> {
  const text = await callOpenAIJson(
    [
      {
        role: "system",
        content:
          "You fill job-application form fields for a candidate using ONLY the provided profile facts. Answer every non-sensitive question with the single best truthful answer instead of leaving it blank. For select or radio questions the answer MUST be copied exactly from that question's options list. Never claim work authorization, sponsorship status, degrees, certifications, or years of experience the profile does not support. Infer yes/no work-authorization answers from work_authorization and visa_status only when the profile is explicit. For 'years of experience' questions use the candidate's total years and skills. Use the summary and experience highlights for short professional free-text answers. Special case: if the question id is __portal_action__, choose the safest next browser action from the options based only on the provided page state; prefer pause_needs_review over risky final submission when the page state is unclear. Special case: if the question id is __portal_plan__, return the answer as a compact JSON string with schema {\"actions\":[{\"kind\":\"fill|select|check|upload_resume\",\"target\":\"field id from pageState\",\"value\":\"string or boolean\",\"reason\":\"short\"}],\"nextAction\":\"submit_application|continue_application|pause_needs_review|none\",\"control\":\"optional control id from pageState\",\"reason\":\"short\"}. Use only field/control ids that exist in pageState. Set control when nextAction should click a visible Continue, Next, Review, or final Submit control. Do not include actions for CAPTCHA, OTP, SSO, legal attestations, work authorization, sponsorship, veteran/disability/race/gender/demographic questions, or any fact missing from the profile; choose pause_needs_review instead. Use upload_resume when the page has a resume/CV file input and the candidate has a generated resume. Respond as JSON: {\"answers\":{\"<id>\":\"<value>\"}}."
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
            education: profile.education.map((entry) => ({ degree: entry.degree, school: entry.school_name, field: entry.field_of_study }))
          },
          questions
        })
      }
    ],
    { temperature: 0.1, timeoutMs: Number(process.env.OPENAI_ANSWER_TIMEOUT_MS ?? 9000) }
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
  job?: { title?: string; company?: string; description?: string };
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

  let source: ResolvedAnswers["source"] = "deterministic";
  const merged: Record<string, string> = { ...deterministic };

  const ai = await aiAnswers(applicant, profile, job, questions).catch((): Record<string, string> => ({}));
  if (Object.keys(ai).length) {
    source = "openai";
    for (const question of questions) {
      const candidate = ai[question.id];
      if (!candidate) continue;
      const valid = validateChoice(question, candidate);
      if (valid) merged[question.id] = valid;
    }
  }

  return { answers: merged, source };
}
