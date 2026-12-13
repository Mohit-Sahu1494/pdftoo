import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";

export const ADMIN_SESSION_COOKIE = "pk_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const JWT_ISSUER = "printkaro";
const JWT_AUDIENCE = "printkaro-admin";

export interface AdminSessionPayload {
  adminId: number;
  email: string;
  exp: number;
}

function getJwtSecretBytes(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    process.env.SESSION_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? process.env.ADMIN_PASSWORD || "printkaro-dev-jwt-secret-change-me"
      : "");
  if (!secret) {
    throw new Error("JWT_SECRET must be set in production.");
  }
  return new TextEncoder().encode(secret);
}

export async function signAdminSessionToken(
  adminId: number,
  email: string
): Promise<string> {
  return new SignJWT({ adminId, email })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(adminId))
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecretBytes());
}

export async function verifyAdminSessionToken(
  token: string | undefined | null
): Promise<AdminSessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (
      typeof payload.adminId !== "number" ||
      typeof payload.email !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    return {
      adminId: payload.adminId,
      email: payload.email,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return request.url.startsWith("https://");
}

export function getSessionCookieOptions(secure = process.env.NODE_ENV === "production") {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
