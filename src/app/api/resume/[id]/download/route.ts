import { NextRequest, NextResponse } from "next/server";
import { canReadUserResource } from "@/lib/access-control";
import { apiError, requireRouteUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { renderResumePdfBuffer, renderResumeWordBuffer, type ResumeContent } from "@/lib/resume";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const resume = await prisma.generatedResume.findUnique({ where: { id } });
  if (!resume) return apiError("Resume not found", 404);
  if (!canReadUserResource(auth.user, resume.user_id)) return apiError("Forbidden", 403);

  const format = request.nextUrl.searchParams.get("format");
  const safeTitle = resume.resume_title.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
  const content = resume.resume_content_json as unknown as ResumeContent;
  if (format === "word" || format === "doc") {
    const buffer = renderResumeWordBuffer(content);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/msword; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeTitle}.doc"`
      }
    });
  }

  const buffer = renderResumePdfBuffer(content);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${request.nextUrl.searchParams.get("preview") === "1" ? "inline" : "attachment"}; filename="${safeTitle}.pdf"`
    }
  });
}
