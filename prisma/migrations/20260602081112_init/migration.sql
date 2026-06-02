-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('master_admin', 'user');

-- CreateEnum
CREATE TYPE "RemoteType" AS ENUM ('remote', 'hybrid', 'onsite', 'flexible');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('found', 'selected', 'resume_generated', 'draft', 'ready_for_review', 'applied', 'failed', 'rejected', 'saved', 'interview');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('draft', 'ready_for_review', 'submitted', 'failed', 'needs_user_info');

-- CreateEnum
CREATE TYPE "ApplicationMethod" AS ENUM ('easy_apply', 'workday', 'greenhouse', 'lever', 'company_portal', 'manual');

-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('pending_user_input', 'completed', 'abandoned');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'user',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserProfile" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "phone" TEXT,
    "location" TEXT,
    "profession" TEXT,
    "years_of_experience" INTEGER,
    "current_title" TEXT,
    "desired_title" TEXT,
    "summary" TEXT,
    "linkedin_url" TEXT,
    "portfolio_url" TEXT,
    "github_url" TEXT,
    "work_authorization" TEXT,
    "visa_status" TEXT,
    "notice_period" TEXT,
    "expected_salary" TEXT,
    "preferred_locations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "remote_preference" TEXT,
    "target_industries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "target_company_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "top_achievements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resume_style" TEXT,
    "open_to_relocation" BOOLEAN NOT NULL DEFAULT false,
    "reusable_answers" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Education" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "school_name" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "field_of_study" TEXT,
    "start_date" TEXT,
    "end_date" TEXT,
    "grade" TEXT,
    "description" TEXT,

    CONSTRAINT "Education_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkExperience" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "job_title" TEXT NOT NULL,
    "location" TEXT,
    "start_date" TEXT,
    "end_date" TEXT,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "responsibilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "achievements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tools_used" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "industry" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkExperience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "project_name" TEXT NOT NULL,
    "description" TEXT,
    "technologies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "achievements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "link" TEXT,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "proficiency" TEXT,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certification" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "issuing_organization" TEXT,
    "issue_date" TEXT,
    "expiry_date" TEXT,
    "credential_url" TEXT,

    CONSTRAINT "Certification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobSearchPreference" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "target_job_title" TEXT NOT NULL,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excluded_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "location" TEXT,
    "remote_type" TEXT,
    "industry" TEXT,
    "salary_range" TEXT,
    "experience_level" TEXT,
    "requested_count" INTEGER NOT NULL DEFAULT 10,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobSearchPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobListing" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "job_title" TEXT NOT NULL,
    "location" TEXT,
    "job_url" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_qualifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "salary_range" TEXT,
    "employment_type" TEXT,
    "remote_type" TEXT,
    "date_posted" TIMESTAMP(3),
    "estimated_match_score" INTEGER NOT NULL DEFAULT 0,
    "application_method" "ApplicationMethod" NOT NULL DEFAULT 'manual',
    "status" "JobStatus" NOT NULL DEFAULT 'found',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedResume" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "job_listing_id" TEXT NOT NULL,
    "resume_title" TEXT NOT NULL,
    "resume_content_json" JSONB NOT NULL,
    "resume_pdf_url" TEXT,
    "ats_score" INTEGER NOT NULL,
    "match_summary" TEXT NOT NULL,
    "matched_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missing_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "added_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedResume_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "job_listing_id" TEXT NOT NULL,
    "generated_resume_id" TEXT,
    "application_status" "ApplicationStatus" NOT NULL DEFAULT 'draft',
    "application_method" "ApplicationMethod" NOT NULL DEFAULT 'manual',
    "submitted_at" TIMESTAMP(3),
    "notes" TEXT,
    "confirmation_number" TEXT,
    "confirmation_snapshot" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationDraft" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "job_listing_id" TEXT NOT NULL,
    "missing_fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required_questions" JSONB NOT NULL DEFAULT '[]',
    "user_answers" JSONB NOT NULL DEFAULT '{}',
    "status" "DraftStatus" NOT NULL DEFAULT 'pending_user_input',
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_user_id_key" ON "UserProfile"("user_id");

-- CreateIndex
CREATE INDEX "Education_user_id_idx" ON "Education"("user_id");

-- CreateIndex
CREATE INDEX "WorkExperience_user_id_idx" ON "WorkExperience"("user_id");

-- CreateIndex
CREATE INDEX "Project_user_id_idx" ON "Project"("user_id");

-- CreateIndex
CREATE INDEX "Skill_user_id_idx" ON "Skill"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Skill_user_id_name_key" ON "Skill"("user_id", "name");

-- CreateIndex
CREATE INDEX "Certification_user_id_idx" ON "Certification"("user_id");

-- CreateIndex
CREATE INDEX "JobSearchPreference_user_id_idx" ON "JobSearchPreference"("user_id");

-- CreateIndex
CREATE INDEX "JobListing_user_id_idx" ON "JobListing"("user_id");

-- CreateIndex
CREATE INDEX "JobListing_user_id_status_idx" ON "JobListing"("user_id", "status");

-- CreateIndex
CREATE INDEX "GeneratedResume_user_id_idx" ON "GeneratedResume"("user_id");

-- CreateIndex
CREATE INDEX "GeneratedResume_job_listing_id_idx" ON "GeneratedResume"("job_listing_id");

-- CreateIndex
CREATE INDEX "Application_user_id_idx" ON "Application"("user_id");

-- CreateIndex
CREATE INDEX "Application_user_id_application_status_idx" ON "Application"("user_id", "application_status");

-- CreateIndex
CREATE INDEX "ApplicationDraft_user_id_idx" ON "ApplicationDraft"("user_id");

-- CreateIndex
CREATE INDEX "ApplicationDraft_job_listing_id_idx" ON "ApplicationDraft"("job_listing_id");

-- CreateIndex
CREATE INDEX "AuditLog_user_id_idx" ON "AuditLog"("user_id");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_created_at_idx" ON "AuditLog"("created_at");

-- AddForeignKey
ALTER TABLE "UserProfile" ADD CONSTRAINT "UserProfile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Education" ADD CONSTRAINT "Education_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkExperience" ADD CONSTRAINT "WorkExperience_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Skill" ADD CONSTRAINT "Skill_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certification" ADD CONSTRAINT "Certification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchPreference" ADD CONSTRAINT "JobSearchPreference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobListing" ADD CONSTRAINT "JobListing_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedResume" ADD CONSTRAINT "GeneratedResume_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedResume" ADD CONSTRAINT "GeneratedResume_job_listing_id_fkey" FOREIGN KEY ("job_listing_id") REFERENCES "JobListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_job_listing_id_fkey" FOREIGN KEY ("job_listing_id") REFERENCES "JobListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_generated_resume_id_fkey" FOREIGN KEY ("generated_resume_id") REFERENCES "GeneratedResume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDraft" ADD CONSTRAINT "ApplicationDraft_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDraft" ADD CONSTRAINT "ApplicationDraft_job_listing_id_fkey" FOREIGN KEY ("job_listing_id") REFERENCES "JobListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
