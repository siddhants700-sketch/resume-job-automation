import { z } from "zod";

const emptyToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);
const optionalText = z.preprocess(emptyToNull, z.string().trim().optional().nullable());
const optionalUrl = z.preprocess(emptyToNull, z.string().trim().url("Enter a full URL starting with https://").optional().nullable());
const optionalLinkedInUrl = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .url("Enter your full LinkedIn profile URL, for example https://www.linkedin.com/in/your-name")
    .refine((value) => {
      const url = new URL(value);
      return /(^|\.)linkedin\.com$/i.test(url.hostname) && /^\/in\/[^/]+/i.test(url.pathname);
    }, "Enter a valid LinkedIn profile link like https://www.linkedin.com/in/your-name")
    .optional()
    .nullable()
);
const optionalGithubUrl = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .url("Enter a full GitHub URL, for example https://github.com/username")
    .refine((value) => {
      const url = new URL(value);
      return /(^|\.)github\.com$/i.test(url.hostname) && url.pathname.length > 1;
    }, "Enter a valid GitHub profile link like https://github.com/username")
    .optional()
    .nullable()
);

export const signupSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2),
  invite_code: z.string().trim().min(1)
});

export const completeSignupSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(10)
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const verifyEmailSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/)
});

export const resendVerificationSchema = z.object({
  email: z.string().email()
});

export const forgotPasswordSchema = z.object({
  email: z.string().email()
});

export const resetPasswordSchema = z.object({
  email: z.string().email(),
  token: z.string().min(32),
  password: z.string().min(10)
});

export const profileSchema = z.object({
  full_name: z.string().min(2).optional(),
  phone: z.preprocess(emptyToNull, z.string().trim().regex(/^[+()\d\s.-]{7,24}$/, "Enter a valid phone number").optional().nullable()),
  location: optionalText,
  profession: optionalText,
  years_of_experience: z.coerce.number().int().min(0).max(60).optional().nullable(),
  current_title: optionalText,
  desired_title: optionalText,
  summary: optionalText,
  linkedin_url: optionalLinkedInUrl,
  portfolio_url: optionalUrl,
  github_url: optionalGithubUrl,
  work_authorization: optionalText,
  visa_status: optionalText,
  notice_period: optionalText,
  expected_salary: optionalText,
  preferred_locations: z.array(z.string()).optional(),
  remote_preference: optionalText,
  target_industries: z.array(z.string()).optional(),
  target_company_types: z.array(z.string()).optional(),
  top_achievements: z.array(z.string()).optional(),
  resume_style: optionalText,
  open_to_relocation: z.boolean().optional()
});

export const experienceSchema = z.object({
  company_name: z.string().min(1),
  job_title: z.string().min(1),
  location: z.string().optional().nullable(),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  is_current: z.boolean().optional(),
  responsibilities: z.array(z.string()).default([]),
  achievements: z.array(z.string()).default([]),
  tools_used: z.array(z.string()).default([]),
  industry: z.string().optional().nullable()
});

export const educationSchema = z.object({
  school_name: z.string().min(1),
  degree: z.string().min(1),
  field_of_study: z.string().optional().nullable(),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  grade: z.string().optional().nullable(),
  description: z.string().optional().nullable()
});

export const skillSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional().nullable(),
  proficiency: z.string().optional().nullable()
});

export const certificationSchema = z.object({
  name: z.string().min(1),
  issuing_organization: optionalText,
  issue_date: optionalText,
  expiry_date: optionalText,
  credential_url: optionalUrl
});

export const jobSearchSchema = z.object({
  target_job_title: z.string().min(2),
  job_description: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  remote_type: z.string().optional().nullable(),
  experience_level: z.string().optional().nullable(),
  salary_range: z.string().optional().nullable(),
  industry: z.string().optional().nullable(),
  keywords: z.array(z.string()).default([]),
  excluded_keywords: z.array(z.string()).default([]),
  requested_count: z.coerce.number().int().min(1).max(100).default(10),
  demo: z.boolean().optional().default(false)
});

export const selectJobsSchema = z.object({
  jobIds: z.array(z.string()).min(1)
});

export const statusSchema = z.object({
  status: z.string().min(1),
  notes: z.string().optional().nullable()
});

export const draftUpdateSchema = z.object({
  user_answers: z.record(z.string(), z.unknown()).default({}),
  save_to_profile: z.boolean().default(false),
  status: z.enum(["pending_user_input", "completed", "abandoned"]).optional()
});

export const submitSchema = z.object({
  confirmation: z.literal(true),
  accuracy_checked: z.literal(true),
  external_submission_confirmed: z.literal(true),
  portal_confirmation: z.string().optional().nullable(),
  notes: z.string().optional().nullable()
});
