import { NextRequest } from "next/server";
import { type JobStatus } from "@prisma/client";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { extractImportantKeywords, type AtsJob } from "@/lib/ats";
import { generateCoverLetter } from "@/lib/cover-letter";
import { importResumeProfile } from "@/lib/profile-import";
import { prisma } from "@/lib/prisma";
import { generateTailoredResume } from "@/lib/resume";
import { unique } from "@/lib/text";

function textValue(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function compactLines(value: string, limit = 10) {
  return unique(
    value
      .split(/\r?\n/)
      .map((line) => line.replace(/^[\s*•-]+/, "").trim())
      .filter((line) => line.length >= 8 && line.length <= 180)
  ).slice(0, limit);
}

function inferTitle(jobDescription: string) {
  const firstStrongLine = compactLines(jobDescription, 4).find((line) => /\b(manager|analyst|engineer|consultant|specialist|associate|director|lead|audit|risk|security|data|product)\b/i.test(line));
  return firstStrongLine?.slice(0, 90) || "Target Role";
}

function buildResumeLabJob(jobDescription: string, roleInput: string, companyInput: string, locationInput: string) {
  const jobTitle = roleInput || inferTitle(jobDescription);
  const baseJob: AtsJob = {
    job_title: jobTitle,
    description: jobDescription,
    requirements: compactLines(jobDescription, 12),
    preferred_qualifications: [],
    remote_type: null
  };
  const keywords = extractImportantKeywords(baseJob).slice(0, 20);
  return {
    ...baseJob,
    company_name: companyInput || "Target Company",
    location: locationInput || null,
    requirements: unique([...baseJob.requirements, ...keywords]).slice(0, 28),
    preferred_qualifications: keywords.slice(0, 8)
  };
}

function profileBundleFromImport(imported: Awaited<ReturnType<typeof importResumeProfile>>, user: { full_name: string; email: string }) {
  return {
    user: {
      full_name: imported.profile.full_name || user.full_name,
      email: user.email
    },
    profile: {
      phone: imported.profile.phone,
      location: imported.profile.location,
      profession: imported.profile.profession,
      years_of_experience: imported.profile.years_of_experience,
      current_title: imported.profile.current_title,
      desired_title: imported.profile.desired_title,
      summary: imported.profile.summary,
      linkedin_url: imported.profile.linkedin_url,
      portfolio_url: imported.profile.portfolio_url,
      github_url: imported.profile.github_url,
      top_achievements: imported.profile.top_achievements
    },
    skills: imported.skills.map((name) => ({ name, category: null })),
    workExperience: imported.workExperience.map((experience) => ({
      company_name: experience.company_name,
      job_title: experience.job_title,
      location: experience.location,
      start_date: experience.start_date,
      end_date: experience.end_date,
      is_current: experience.is_current,
      responsibilities: experience.responsibilities,
      achievements: experience.achievements,
      tools_used: experience.tools_used,
      industry: null
    })),
    education: imported.education.map((education) => ({
      school_name: education.school_name,
      degree: education.degree,
      field_of_study: education.field_of_study,
      end_date: education.end_date
    })),
    projects: [],
    certifications: imported.certifications.map((certification) => ({
      name: certification.name,
      issuing_organization: certification.issuing_organization,
      credential_url: certification.credential_url
    }))
  };
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const formData = await request.formData();
    const resumeFile = formData.get("resume");
    const jobDescription = textValue(formData.get("job_description"));
    const includeCoverLetter = textValue(formData.get("include_cover_letter")) === "true";

    if (!(resumeFile instanceof File)) return apiError("Upload your current resume first.", 400);
    if (jobDescription.length < 120) return apiError("Paste the full job description so the ATS resume has enough signal.", 400);

    const job = buildResumeLabJob(
      jobDescription,
      textValue(formData.get("target_role")),
      textValue(formData.get("company_name")),
      textValue(formData.get("location"))
    );
    const imported = await importResumeProfile(resumeFile);
    const profileBundle = profileBundleFromImport(imported, auth.user);
    const resumeContent = await generateTailoredResume(profileBundle, job);
    const coverLetter = includeCoverLetter ? await generateCoverLetter(resumeContent, job) : null;

    const jobRecord = await prisma.jobListing.create({
      data: {
        user_id: auth.user.id,
        source: "Resume Lab",
        company_name: job.company_name,
        job_title: job.job_title,
        location: job.location,
        job_url: `https://resumebuild.store/resume-lab/${Date.now()}`,
        description: job.description,
        requirements: job.requirements,
        preferred_qualifications: job.preferred_qualifications ?? [],
        estimated_match_score: resumeContent.ats.score,
        status: "saved" as JobStatus
      }
    });

    const resume = await prisma.generatedResume.create({
      data: {
        user_id: auth.user.id,
        job_listing_id: jobRecord.id,
        resume_title: `${resumeContent.contact.name} - ${job.job_title}`,
        resume_content_json: resumeContent,
        ...(coverLetter
          ? {
              cover_letter_title: `${resumeContent.contact.name} - ${job.job_title} Cover Letter`,
              cover_letter_json: coverLetter,
              cover_letter_created_at: new Date()
            }
          : {}),
        ats_score: resumeContent.ats.score,
        match_summary: resumeContent.ats.summary,
        matched_keywords: resumeContent.ats.matchedKeywords,
        missing_keywords: resumeContent.ats.missingKeywords,
        added_keywords: resumeContent.ats.addedKeywords,
        recommendations: resumeContent.ats.recommendations
      }
    });

    return ok({
      resume: {
        id: resume.id,
        title: resume.resume_title,
        atsScore: resume.ats_score,
        coverLetterCreated: Boolean(coverLetter)
      },
      importedWarnings: imported.warnings,
      next: `/resumes/${resume.id}`
    });
  } catch (error) {
    console.error("resume_lab.generate.failed", error);
    return apiError("Resume Lab generation failed", 400, error instanceof Error ? error.message : error);
  }
}
