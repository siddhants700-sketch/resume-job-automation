import { z } from "zod";

export const signupSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2)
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
  phone: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  profession: z.string().optional().nullable(),
  years_of_experience: z.coerce.number().int().min(0).max(60).optional().nullable(),
  current_title: z.string().optional().nullable(),
  desired_title: z.string().optional().nullable(),
  summary: z.string().optional().nullable(),
  linkedin_url: z.string().optional().nullable(),
  portfolio_url: z.string().optional().nullable(),
  github_url: z.string().optional().nullable(),
  work_authorization: z.string().optional().nullable(),
  visa_status: z.string().optional().nullable(),
  notice_period: z.string().optional().nullable(),
  expected_salary: z.string().optional().nullable(),
  preferred_locations: z.array(z.string()).optional(),
  remote_preference: z.string().optional().nullable(),
  target_industries: z.array(z.string()).optional(),
  target_company_types: z.array(z.string()).optional(),
  top_achievements: z.array(z.string()).optional(),
  resume_style: z.string().optional().nullable(),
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
  issuing_organization: z.string().optional().nullable(),
  issue_date: z.string().optional().nullable(),
  expiry_date: z.string().optional().nullable(),
  credential_url: z.string().optional().nullable()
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
  requested_count: z.coerce.number().int().min(1).max(100).default(10)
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
  notes: z.string().optional().nullable()
});
