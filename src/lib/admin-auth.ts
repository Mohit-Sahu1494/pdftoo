import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { admins, getDb } from "@/db";
import { ensureAdminFromEnv } from "@/db/seed";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
  type AdminSessionPayload,
} from "./auth";

let envAdminEnsured = false;

export async function authenticateAdmin(
  emailInput: string,
  password: string
): Promise<{ id: number; email: string } | null> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) return null;

  if (!envAdminEnsured) {
    await ensureAdminFromEnv();
    envAdminEnsured = true;
  }

  const db = getDb();
  const [admin] = await db
    .select()
    .from(admins)
    .where(eq(admins.email, email))
    .limit(1);

  if (!admin) return null;

  const matches = await bcrypt.compare(password, admin.passwordHash);
  if (!matches) return null;

  return { id: admin.id, email: admin.email };
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}
