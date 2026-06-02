import { NextRequest } from "next/server";
import { canMutateUserResource } from "@/lib/access-control";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { generateCoverLetter } from "@/lib/cover-letter";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import type { ResumeContent } from "@/lib/resume";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const resume = await prisma.generatedResume.findUnique({ where: { id }, include: { job_listing: true } });
  if (!resume) return apiError("Resume not found", 404);
  if (!canMutateUserResource(auth.user, resume.user_id)) return apiError("Forbidden", 403);

  const content = await generateCoverLetter(resume.resume_content_json as unknown as ResumeContent, resume.job_listing);
  const updated = await prisma.generatedResume.update({
    where: { id },
    data: {
      cover_letter_title: `${resume.resume_title} Cover Letter`,
      cover_letter_json: content,
      cover_letter_created_at: new Date()
    }
  });

  await logAudit({ userId: auth.user.id, action: "cover_letter.generate", entityType: "generated_resume", entityId: id, metadata: { jobId: resume.job_listing_id } });
  return ok({ resume: updated });
}
