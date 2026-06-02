import { NextRequest } from "next/server";
import { apiError, ok } from "@/lib/api";
import { getCurrentUserFromRequest } from "@/lib/session";

export async function GET(request: NextRequest) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return apiError("Unauthorized", 401);
  return ok({ user });
}
