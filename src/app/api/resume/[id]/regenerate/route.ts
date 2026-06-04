import { NextRequest } from "next/server";
import { canMutateUserResource } from "@/lib/access-control";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getProfileBundle } from "@/lib/profile";
import { generateTailoredResume } from "@/lib/resume";
import { getResumeRequirementDetails } from "@/lib/resume-requirements";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const existing = await prisma.generatedResume.findUnique({ where: { id }, include: { job_listing: true } });
  if (!existing) return apiError("Resume not found", 404);
  if (!canMutateUserResource(auth.user, existing.user_id)) return apiError("Forbidden", 403);

  const profile = await getProfileBundle(existing.user_id);
  if (!profile) return apiError("User profile not found.", 404);

  const requirementDetails = getResumeRequirementDetails(profile);
  if (requirementDetails) return apiError(requirementDetails.message, 422, requirementDetails);

  const content = await generateTailoredResume(profile, existing.job_listing);
  const resume = await prisma.generatedResume.update({
    where: { id },
    data: {
      resume_content_json: content,
      ats_score: content.ats.score,
      match_summary: content.ats.summary,
      matched_keywords: content.ats.matchedKeywords,
      missing_keywords: content.ats.missingKeywords,
      added_keywords: content.ats.addedKeywords,
      recommendations: content.ats.recommendations
    }
  });

  await logAudit({ userId: auth.user.id, action: "resume.regenerate", entityType: "generated_resume", entityId: id });
  return ok({ resume });
}
