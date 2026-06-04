import { randomBytes, createCipheriv, createHash } from "crypto";
import { decodeJwt, jwtVerify, SignJWT } from "jose";
import type { ConnectedAccount, ConnectedAccountProvider } from "@/lib/autopilot";

export const oauthStateCookieName = "careerpilot_oauth_state";

type OAuthProviderConfig = {
  provider: ConnectedAccountProvider;
  label: string;
  envPrefix: "GOOGLE" | "LINKEDIN" | "INDEED";
  authUrl: string;
  tokenUrl: string;
  userInfoUrl?: string;
  scopes: string[];
  permissions: string[];
  usesGenericEndpoints?: boolean;
};

export const oauthProviders: Record<ConnectedAccountProvider, OAuthProviderConfig> = {
  google: {
    provider: "google",
    label: "Google",
    envPrefix: "GOOGLE",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userInfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    scopes: ["openid", "email", "profile"],
    permissions: ["Your Google account name", "Your Google email address", "Basic profile picture if Google returns one"]
  },
  linkedin: {
    provider: "linkedin",
    label: "LinkedIn",
    envPrefix: "LINKEDIN",
    authUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    userInfoUrl: "https://api.linkedin.com/v2/userinfo",
    scopes: ["openid", "profile", "email"],
    permissions: ["Your LinkedIn name", "Your LinkedIn email address", "Basic profile identity for matching applications"]
  },
  indeed: {
    provider: "indeed",
    label: "Indeed",
    envPrefix: "INDEED",
    authUrl: process.env.INDEED_OAUTH_AUTH_URL || "",
    tokenUrl: process.env.INDEED_OAUTH_TOKEN_URL || "",
    userInfoUrl: process.env.INDEED_OAUTH_USERINFO_URL || "",
    scopes: (process.env.INDEED_OAUTH_SCOPES || "openid email profile").split(/\s+/).filter(Boolean),
    permissions: ["Your Indeed account identity", "Your Indeed email address when available", "Application access granted by your Indeed partner app"],
    usesGenericEndpoints: true
  }
};

export function appBaseUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(secret);
}

export function oauthProvider(provider: string) {
  if (provider === "google" || provider === "linkedin" || provider === "indeed") return oauthProviders[provider];
  return null;
}

export function oauthRedirectUri(provider: ConnectedAccountProvider, baseUrl?: string) {
  const base = (baseUrl || appBaseUrl()).replace(/\/+$/, "");
  return `${base}/api/oauth/${provider}/callback`;
}

export function oauthCredentials(config: OAuthProviderConfig) {
  const clientId = process.env[`${config.envPrefix}_OAUTH_CLIENT_ID`] || "";
  const clientSecret = process.env[`${config.envPrefix}_OAUTH_CLIENT_SECRET`] || "";
  const authUrl = config.authUrl || process.env[`${config.envPrefix}_OAUTH_AUTH_URL`] || "";
  const tokenUrl = config.tokenUrl || process.env[`${config.envPrefix}_OAUTH_TOKEN_URL`] || "";
  return {
    clientId,
    clientSecret,
    authUrl,
    tokenUrl,
    configured: Boolean(clientId && clientSecret && authUrl && tokenUrl)
  };
}

export async function createOAuthStateToken({ userId, provider }: { userId: string; provider: ConnectedAccountProvider }) {
  return new SignJWT({ provider, nonce: randomBytes(16).toString("base64url") })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secretKey());
}

export async function readOAuthStateToken(token?: string | null) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || !payload.provider) return null;
    const provider = oauthProvider(String(payload.provider));
    if (!provider) return null;
    return {
      userId: String(payload.sub),
      provider: provider.provider
    };
  } catch {
    return null;
  }
}

export function buildAuthorizationUrl(config: OAuthProviderConfig, state: string, redirectUri?: string) {
  const credentials = oauthCredentials(config);
  const url = new URL(credentials.authUrl);
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("redirect_uri", redirectUri || oauthRedirectUri(config.provider));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", config.scopes.join(" "));
  url.searchParams.set("state", state);
  if (config.provider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "consent");
  }
  return url;
}

type TokenSet = {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  [key: string]: unknown;
};

function encryptionKey() {
  const secret = process.env.OAUTH_TOKEN_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("OAUTH_TOKEN_ENCRYPTION_KEY or SESSION_SECRET must be at least 32 characters.");
  return createHash("sha256").update(secret).digest();
}

function encryptTokenSet(tokenSet: TokenSet) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokenSet), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

function decodeIdToken(tokenSet: TokenSet) {
  if (!tokenSet.id_token) return {};
  try {
    return decodeJwt(tokenSet.id_token) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function fetchUserInfo(config: OAuthProviderConfig, tokenSet: TokenSet) {
  if (!config.userInfoUrl || !tokenSet.access_token) return {};
  try {
    const response = await fetch(config.userInfoUrl, {
      headers: { Authorization: `Bearer ${tokenSet.access_token}` }
    });
    if (!response.ok) return {};
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function accountFromTokenSet(config: OAuthProviderConfig, tokenSet: TokenSet, userInfo: Record<string, unknown>): ConnectedAccount {
  const idToken = decodeIdToken(tokenSet);
  const source = { ...idToken, ...userInfo };
  const expiresAt = tokenSet.expires_in ? new Date(Date.now() + Number(tokenSet.expires_in) * 1000).toISOString() : undefined;
  const scopeText = stringValue(tokenSet.scope);
  return {
    provider: config.provider,
    label: config.label,
    status: "connected",
    connectedAt: new Date().toISOString(),
    method: "oauth",
    email: stringValue(source.email),
    displayName: stringValue(source.name) || [stringValue(source.given_name), stringValue(source.family_name)].filter(Boolean).join(" ") || undefined,
    avatarUrl: stringValue(source.picture),
    scopes: scopeText ? scopeText.split(/\s+/).filter(Boolean) : config.scopes,
    expiresAt,
    encryptedTokenSet: encryptTokenSet(tokenSet)
  };
}

export async function completeOAuthExchange(config: OAuthProviderConfig, code: string, redirectUri?: string) {
  const credentials = oauthCredentials(config);
  if (!credentials.configured) throw new Error(`${config.label} connection is not configured yet.`);
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri || oauthRedirectUri(config.provider),
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret
  });
  const response = await fetch(credentials.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`${config.label} rejected the connection. ${details}`.trim());
  }
  const tokenSet = (await response.json()) as TokenSet;
  const userInfo = await fetchUserInfo(config, tokenSet);
  return accountFromTokenSet(config, tokenSet, userInfo);
}
