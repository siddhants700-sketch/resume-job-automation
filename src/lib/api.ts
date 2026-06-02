import { NextRequest, NextResponse } from "next/server";
import { canAccessAdmin } from "@/lib/access-control";
import { getCurrentUserFromRequest } from "@/lib/session";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

export async function requireRouteUser(request: NextRequest) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return { user: null, response: apiError("Unauthorized", 401) };
  }
  return { user, response: null };
}

export async function requireRouteAdmin(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth;
  if (!canAccessAdmin(auth.user)) {
    return { user: auth.user, response: apiError("Forbidden", 403) };
  }
  return auth;
}

export async function parseJson<T>(request: NextRequest): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error("Invalid JSON request body");
  }
}
