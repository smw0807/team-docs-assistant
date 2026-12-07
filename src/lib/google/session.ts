import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { HttpError } from "@/lib/errors";

const SESSION_COOKIE = "team_docs_session";
const LOGIN_COOKIE = "team_docs_login";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/documents",
];

interface Session {
  access: string;
  refresh?: string;
  accessExpires: number;
  email?: string;
}

interface TokenResult {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

function appOrigin() {
  try {
    const url = new URL(process.env.APP_URL ?? "");
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
      return url.origin;
    }
  } catch {
    // Invalid or missing deployment URL.
  }
  return undefined;
}

function isConfigured() {
  return Boolean(appOrigin() && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_SHARED_DRIVE_ID && (process.env.SESSION_SECRET?.length ?? 0) >= 32);
}

function config() {
  if (!isConfigured()) throw new HttpError(503, "Google 연결 환경 변수를 확인해 주세요.");
  return {
    origin: appOrigin()!,
    client: process.env.GOOGLE_CLIENT_ID!,
    secret: process.env.GOOGLE_CLIENT_SECRET!,
    drive: process.env.GOOGLE_SHARED_DRIVE_ID!,
    key: createHash("sha256").update(process.env.SESSION_SECRET!).digest(),
  };
}

export function configuredDriveId() {
  return config().drive;
}

export function configuredOrigin() {
  return config().origin;
}

async function writeCookie(name: string, value: unknown, ttl: number) {
  const { origin, key, client, drive } = config();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from([name, origin, client, drive].join("|")));
  const plaintext = JSON.stringify({ value, expires: Date.now() + ttl * 1000 });
  const encrypted = Buffer.concat([iv, cipher.update(plaintext, "utf8"), cipher.final(), cipher.getAuthTag()]);
  (await cookies()).set(name, encrypted.toString("base64url"), {
    path: "/", httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), maxAge: ttl,
  });
}

async function readCookie<T>(name: string): Promise<T | undefined> {
  const raw = (await cookies()).get(name)?.value;
  if (!raw) return;
  const { origin, key, client, drive } = config();
  try {
    const bytes = Buffer.from(raw, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from([name, origin, client, drive].join("|")));
    decipher.setAuthTag(bytes.subarray(-16));
    const text = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString("utf8");
    const record = JSON.parse(text) as { value: T; expires: number };
    if (Date.now() < record.expires) return record.value;
  } catch {
    // An invalid cookie has no authentication authority.
  }
}

async function exchange(params: Record<string, string>): Promise<TokenResult> {
  const { client, secret } = config();
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ ...params, client_id: client, client_secret: secret }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    if (response.status >= 500) throw new HttpError(502, "Google 인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    throw new HttpError(401, "Google 로그인이 만료되었거나 승인되지 않았습니다. 다시 연결해 주세요.");
  }
  const tokens = await response.json() as TokenResult;
  if (!tokens.access_token || !(tokens.expires_in > 0)) throw new HttpError(502, "Google 인증 응답을 확인할 수 없습니다.");
  return tokens;
}

export async function getConnection(): Promise<{ configured: boolean; connected: boolean; email?: string }> {
  if (!isConfigured()) return { configured: false, connected: false };
  const session = await readCookie<Session>(SESSION_COOKIE);
  const connected = Boolean(session && (session.refresh || session.accessExpires > Date.now()));
  return { configured: true, connected, email: connected ? session?.email : undefined };
}

export async function startLogin() {
  const { origin, client } = config();
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  await writeCookie(LOGIN_COOKIE, { state, verifier }, 600);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client, redirect_uri: origin + "/api/auth/callback", response_type: "code",
    scope: SCOPES.join(" "), state, code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256", access_type: "offline", prompt: "consent select_account",
  }).toString();
  return url;
}

export async function completeLogin(query: URLSearchParams) {
  const { origin } = config();
  const flow = await readCookie<{ state: string; verifier: string }>(LOGIN_COOKIE);
  (await cookies()).delete(LOGIN_COOKIE);
  if (!flow || query.get("state") !== flow.state) {
    throw new HttpError(400, "로그인 요청이 만료되었습니다. Google 연결을 다시 시도해 주세요.");
  }
  const code = query.get("code");
  if (!code || query.has("error")) throw new HttpError(401, "Google 연결이 취소되었습니다.");
  const tokens = await exchange({
    grant_type: "authorization_code", code, code_verifier: flow.verifier, redirect_uri: origin + "/api/auth/callback",
  });
  const granted = new Set(tokens.scope?.split(" "));
  if (tokens.scope && SCOPES.slice(2).some(scope => !granted.has(scope))) {
    throw new HttpError(403, "공유 드라이브 검색 및 문서 편집 권한을 승인해 주세요.");
  }
  const user = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: "Bearer " + tokens.access_token }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  const profile = user.ok ? await user.json() as { email?: string; email_verified?: boolean } : {};
  await writeCookie(SESSION_COOKIE, {
    access: tokens.access_token, refresh: tokens.refresh_token, accessExpires: Date.now() + tokens.expires_in * 1000,
    email: profile.email_verified ? profile.email : undefined,
  } satisfies Session, SESSION_SECONDS);
}

export async function clearLogin() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(LOGIN_COOKIE);
}

export async function accessToken() {
  const session = await readCookie<Session>(SESSION_COOKIE);
  if (!session) throw new HttpError(401, "Google 계정에 연결해 주세요.");
  if (session.accessExpires > Date.now() + 30000) return session.access;
  if (!session.refresh) throw new HttpError(401, "Google 로그인이 만료되었습니다. 다시 연결해 주세요.");
  let tokens: TokenResult;
  try {
    tokens = await exchange({ grant_type: "refresh_token", refresh_token: session.refresh });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) await clearLogin();
    throw error;
  }
  await writeCookie(SESSION_COOKIE, {
    ...session, access: tokens.access_token, refresh: tokens.refresh_token ?? session.refresh,
    accessExpires: Date.now() + tokens.expires_in * 1000,
  }, SESSION_SECONDS);
  return tokens.access_token;
}
