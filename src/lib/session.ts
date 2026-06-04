import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const sessionCookieName = "careerpilot_session";
export const recentLoginCookieName = "careerpilot_recent_login";

const sessionMaxAgeSeconds = 60 * 60 * 24 * 7;
const recentLoginMaxAgeSeconds = 60 * 30;

export type SessionPayload = {
  sub: string;
  email: string;
  role: "master_admin" | "user";
};

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: { id: string; email: string; role: "master_admin" | "user" }) {
  return new SignJWT({ email: user.email, role: user.role, kind: "session" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey());
}

export async function createRecentLoginToken(user: { id: string; email: string; role: "master_admin" | "user" }) {
  return new SignJWT({ email: user.email, role: user.role, kind: "recent_login" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(secretKey());
}

export async function readSessionToken(token?: string | null): Promise<SessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || !payload.email || !payload.role) return null;
    if (payload.kind && payload.kind !== "session") return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: payload.role as "master_admin" | "user"
    };
  } catch {
    return null;
  }
}

export async function readRecentLoginToken(token?: string | null): Promise<SessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || !payload.email || !payload.role || payload.kind !== "recent_login") return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: payload.role as "master_admin" | "user"
    };
  } catch {
    return null;
  }
}

export function attachSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionMaxAgeSeconds
  });
  return response;
}

export function attachRecentLoginCookie(response: NextResponse, token: string) {
  response.cookies.set(recentLoginCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: recentLoginMaxAgeSeconds
  });
  return response;
}

export async function attachAuthCookies(response: NextResponse, user: { id: string; email: string; role: "master_admin" | "user" }) {
  attachSessionCookie(response, await createSessionToken(user));
  attachRecentLoginCookie(response, await createRecentLoginToken(user));
  return response;
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  response.cookies.set(recentLoginCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  return response;
}

export async function getRecentLoginUserFromRequest(request: NextRequest) {
  const payload = await readRecentLoginToken(request.cookies.get(recentLoginCookieName)?.value);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      full_name: true,
      role: true,
      is_active: true,
      signup_completed_at: true,
      email_verified_at: true,
      created_at: true,
      updated_at: true
    }
  });

  if (!user?.is_active || !user.signup_completed_at || !user.email_verified_at) return null;
  return user;
}

export async function getCurrentUserFromRequest(request: NextRequest) {
  const payload = await readSessionToken(request.cookies.get(sessionCookieName)?.value);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      full_name: true,
      role: true,
      is_active: true,
      created_at: true,
      updated_at: true
    }
  });

  if (!user?.is_active) return null;
  return user;
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const payload = await readSessionToken(cookieStore.get(sessionCookieName)?.value);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      full_name: true,
      role: true,
      is_active: true,
      created_at: true,
      updated_at: true
    }
  });

  if (!user?.is_active) return null;
  return user;
}
