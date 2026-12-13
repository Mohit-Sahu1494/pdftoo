import "./load-env";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { admins, getDb, settings, type Settings } from "./index";

const SETTINGS_CACHE_TTL_MS = 30_000;
let cachedSettings: { value: Settings; expiresAt: number } | null = null;

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export async function getOrInitSettings(forceFresh = false): Promise<Settings> {
  if (!forceFresh && cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, 1))
    .limit(1);

  if (existing) {
    cachedSettings = {
      value: existing,
      expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS,
    };
    return existing;
  }

  const defaultCost = Number.parseInt(
    process.env.COST_PER_PAGE_PAISE || "50",
    10
  );

  await db
    .insert(settings)
    .values({
      id: 1,
      bwRatePaise: 200,
      colorRatePaise: 1000,
      maxFileMb: 25,
      costPerPagePaise:
        Number.isFinite(defaultCost) && defaultCost >= 0 ? defaultCost : 50,
    })
    .onConflictDoNothing();

  const [created] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, 1))
    .limit(1);

  if (!created) {
    throw new Error("Failed to initialize settings row.");
  }

  cachedSettings = {
    value: created,
    expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS,
  };
  return created;
}

export async function ensureAdminFromEnv(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    return;
  }

  const db = getDb();
  const [existing] = await db
    .select({ id: admins.id })
    .from(admins)
    .where(eq(admins.email, email))
    .limit(1);

  if (existing) {
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await db
    .insert(admins)
    .values({
      email,
      passwordHash,
    })
    .onConflictDoNothing();
}

async function runCliSeed() {
  await getOrInitSettings(true);
  await ensureAdminFromEnv();
  console.log("PrintKaro database seed completed.");
}

if (
  typeof process !== "undefined" &&
  process.argv[1] &&
  process.argv[1].endsWith("seed.ts")
) {
  runCliSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
