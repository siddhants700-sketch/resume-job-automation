import { NextRequest, NextResponse } from "next/server";
import { canReadUserResource } from "@/lib/access-control";
import { apiError, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { renderResumePdfBuffer, type ResumeContent } from "@/lib/resume";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const resume = await prisma.generatedResume.findUnique({ where: { id } });
  if (!resume) return apiError("Resume not found", 404);
  if (!canReadUserResource(auth.user, resume.user_id)) return apiError("Forbidden", 403);

  const buffer = renderResumePdfBuffer(resume.resume_content_json as unknown as ResumeContent);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${resume.resume_title.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.pdf"`
    }
  });
}
