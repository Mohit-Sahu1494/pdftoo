import fs from "node:fs";
import path from "node:path";

/**
 * Loads .env.local and .env into process.env for CLI scripts (tsx / drizzle-kit)
 * without overriding variables already set in the environment.
 */
export function loadEnvFiles(): void {
  const cwd = process.cwd();
  const files = [".env.local", ".env"];

  for (const file of files) {
    const fullPath = path.join(cwd, file);
    if (!fs.existsSync(fullPath)) continue;

    const content = fs.readFileSync(fullPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;

      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;

      const key = line.slice(0, eqIndex).trim();
      if (!key || process.env[key] !== undefined) continue;

      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

loadEnvFiles();
