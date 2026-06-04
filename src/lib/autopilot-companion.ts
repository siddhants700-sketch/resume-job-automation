import { jwtVerify, SignJWT } from "jose";

export type CompanionPayload = {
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

export async function createCompanionToken(user: { id: string; email: string; role: "master_admin" | "user" }) {
  return new SignJWT({ email: user.email, role: user.role, kind: "browser_companion" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secretKey());
}

export async function readCompanionToken(token?: string | null): Promise<CompanionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || !payload.email || !payload.role || payload.kind !== "browser_companion") return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: payload.role as "master_admin" | "user"
    };
  } catch {
    return null;
  }
}

export function bearerToken(headerValue: string | null) {
  const header = headerValue ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
}

