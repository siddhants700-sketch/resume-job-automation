import { NextRequest } from "next/server";
import { apiError, ok, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { importResumeProfile } from "@/lib/profile-import";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("resume");
    if (!(file instanceof File)) return apiError("Upload a PDF, DOCX, TXT, or RTF resume.", 400);

    const imported = await importResumeProfile(file);
    await logAudit({ userId: auth.user.id, action: "profile.resume_import.preview", entityType: "profile", entityId: auth.user.id });
    return ok({ imported });
  } catch (error) {
    return apiError("Resume import failed", 400, error instanceof Error ? error.message : error);
  }
}
