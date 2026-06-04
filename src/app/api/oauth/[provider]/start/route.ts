import { NextRequest, NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/api";
import { buildAuthorizationUrl, createOAuthStateToken, oauthCredentials, oauthProvider, oauthStateCookieName } from "@/lib/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { provider } = await params;
  const config = oauthProvider(provider);
  if (!config) return NextResponse.redirect(new URL("/autopilot?connection=unknown-provider", request.url));

  const credentials = oauthCredentials(config);
  if (!credentials.configured) return NextResponse.redirect(new URL(`/autopilot/connect/${config.provider}?error=setup`, request.url));

  const state = await createOAuthStateToken({ userId: auth.user.id, provider: config.provider });
  const response = NextResponse.redirect(buildAuthorizationUrl(config, state));
  response.cookies.set(oauthStateCookieName, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10
  });
  return response;
}
