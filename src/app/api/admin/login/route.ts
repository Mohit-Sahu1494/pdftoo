import { NextResponse } from "next/server";
import { authenticateAdmin } from "@/lib/admin-auth";
import {
  ADMIN_SESSION_COOKIE,
  getSessionCookieOptions,
  isSecureRequest,
  signAdminSessionToken,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

interface LoginBody {
  email?: unknown;
  password?: unknown;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`admin-login:${ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait 10 minutes." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as LoginBody;
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const admin = await authenticateAdmin(body.email, body.password);
    if (!admin) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const token = await signAdminSessionToken(admin.id, admin.email);
    const response = NextResponse.json({
      ok: true,
      admin: { id: admin.id, email: admin.email },
    });
    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      token,
      getSessionCookieOptions(isSecureRequest(request))
    );
    return response;
  } catch (err) {
    console.error("Admin login error:", err);
    return NextResponse.json(
      { error: "Login failed. Please try again." },
      { status: 500 }
    );
  }
}
