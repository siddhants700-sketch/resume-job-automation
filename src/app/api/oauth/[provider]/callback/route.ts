import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiError, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { defaultAutopilotRules, mergeAutopilotRules, type AutopilotRules } from "@/lib/autopilot";
import { completeOAuthExchange, oauthProvider, oauthRedirectUri, oauthStateCookieName, readOAuthStateToken } from "@/lib/oauth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function currentRules(value: unknown): AutopilotRules {
  const reusable = typeof value === "object" && value ? (value as { autopilot?: Partial<AutopilotRules> }) : {};
  return { ...defaultAutopilotRules, ...(reusable.autopilot ?? {}) };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;
  const { provider } = await params;
  const config = oauthProvider(provider);
  if (!config) return apiError("Unknown provider", 404);

  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return NextResponse.redirect(new URL(`/autopilot/connect/${config.provider}?error=provider`, request.url));

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = request.cookies.get(oauthStateCookieName)?.value;
  if (!code || !state || !cookieState || state !== cookieState) {
    return NextResponse.redirect(new URL(`/autopilot/connect/${config.provider}?error=state`, request.url));
  }

  const parsedState = await readOAuthStateToken(state);
  if (!parsedState || parsedState.userId !== auth.user.id || parsedState.provider !== config.provider) {
    return NextResponse.redirect(new URL(`/autopilot/connect/${config.provider}?error=state`, request.url));
  }

  try {
    const redirectUri = oauthRedirectUri(config.provider, new URL(request.url).origin);
    const account = await completeOAuthExchange(config, code, redirectUri);
    const existing = await prisma.userProfile.findUnique({ where: { user_id: auth.user.id } });
    const rules = currentRules(existing?.reusable_answers);
    const connectedAccounts = { ...(rules.connectedAccounts ?? {}), [config.provider]: account };
    const linkedInAccessConfirmed = Boolean(connectedAccounts.linkedin || connectedAccounts.indeed);
    const reusableAnswers = mergeAutopilotRules(existing?.reusable_answers, {
      connectedAccounts,
      linkedInAccessConfirmed
    }) as Prisma.InputJsonObject;

    await prisma.userProfile.upsert({
      where: { user_id: auth.user.id },
      update: { reusable_answers: reusableAnswers },
      create: {
        user_id: auth.user.id,
        reusable_answers: reusableAnswers
      }
    });

    await logAudit({
      userId: auth.user.id,
      action: "autopilot.oauth.connected",
      entityType: "autopilot_account",
      entityId: config.provider,
      metadata: { provider: config.provider, scopes: account.scopes, email: account.email }
    });

    const response = NextResponse.redirect(new URL(`/autopilot?connection=${config.provider}`, request.url));
    response.cookies.set(oauthStateCookieName, "", { httpOnly: true, path: "/", maxAge: 0 });
    return response;
  } catch (callbackError) {
    console.error("oauth.callback.failed", callbackError);
    return NextResponse.redirect(new URL(`/autopilot/connect/${config.provider}?error=callback`, request.url));
  }
}
