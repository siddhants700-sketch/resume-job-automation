import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getProfileBundle } from "@/lib/profile";
import { generateTailoredResume } from "@/lib/resume";
import { getResumeRequirementDetails } from "@/lib/resume-requirements";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { jobId } = await params;

  const [profile, job] = await Promise.all([
    getProfileBundle(auth.user.id),
    prisma.jobListing.findFirst({ where: { id: jobId, user_id: auth.user.id } })
  ]);
  if (!profile) return apiError("User profile not found.", 404);
  if (!job) return apiError("Job not found", 404);

  const requirementDetails = getResumeRequirementDetails(profile);
  if (requirementDetails) return apiError(requirementDetails.message, 422, requirementDetails);

  const content = await generateTailoredResume(profile, job);
  const resume = await prisma.generatedResume.create({
    data: {
      user_id: auth.user.id,
      job_listing_id: job.id,
      resume_title: `${profile.user.full_name} - ${job.job_title}`,
      resume_content_json: content,
      ats_score: content.ats.score,
      match_summary: content.ats.summary,
      matched_keywords: content.ats.matchedKeywords,
      missing_keywords: content.ats.missingKeywords,
      added_keywords: content.ats.addedKeywords,
      recommendations: content.ats.recommendations
    }
  });

  await prisma.jobListing.update({ where: { id: job.id }, data: { status: "resume_generated", estimated_match_score: content.ats.score } });
  await logAudit({ userId: auth.user.id, action: "resume.generate", entityType: "generated_resume", entityId: resume.id, metadata: { jobId: job.id, score: content.ats.score } });

  return ok({ resume });
}
