import { NextRequest, NextResponse } from "next/server";
import { canReadUserResource } from "@/lib/access-control";
import { apiError, requireRouteUser } from "@/lib/api";
import { renderCoverLetterPdfBuffer, renderCoverLetterWordBuffer, type CoverLetterContent } from "@/lib/cover-letter";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const resume = await prisma.generatedResume.findUnique({ where: { id } });
  if (!resume) return apiError("Resume not found", 404);
  if (!canReadUserResource(auth.user, resume.user_id)) return apiError("Forbidden", 403);
  if (!resume.cover_letter_json) return apiError("Cover letter has not been generated.", 404);

  const format = request.nextUrl.searchParams.get("format");
  const safeTitle = (resume.cover_letter_title ?? `${resume.resume_title} Cover Letter`).replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
  const content = resume.cover_letter_json as unknown as CoverLetterContent;
  if (format === "word" || format === "doc") {
    const buffer = renderCoverLetterWordBuffer(content);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/msword; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeTitle}.doc"`
      }
    });
  }

  const buffer = renderCoverLetterPdfBuffer(content);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeTitle}.pdf"`
    }
  });
}
