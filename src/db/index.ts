import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import {
  drizzle as drizzleHttp,
  type NeonHttpDatabase,
} from "drizzle-orm/neon-http";
import {
  drizzle as drizzlePool,
  type NeonDatabase,
} from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;
let cachedPoolDb: NeonDatabase<typeof schema> | null = null;

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set. Configure your Neon Postgres connection string in .env."
    );
  }
  return databaseUrl;
}

export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cachedDb) return cachedDb;
  const sql = neon(getDatabaseUrl());
  cachedDb = drizzleHttp(sql, { schema });
  return cachedDb;
}

export function getPoolDb(): NeonDatabase<typeof schema> {
  if (cachedPoolDb) return cachedPoolDb;
  if (typeof globalThis.WebSocket !== "undefined") {
    neonConfig.webSocketConstructor = globalThis.WebSocket;
  }
  const pool = new Pool({ connectionString: getDatabaseUrl() });
  cachedPoolDb = drizzlePool(pool, { schema });
  return cachedPoolDb;
}

export type DbTransaction = Parameters<
  Parameters<NeonDatabase<typeof schema>["transaction"]>[0]
>[0];

export async function withDbTransaction<T>(
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  const poolDb = getPoolDb();
  return poolDb.transaction(fn);
}

export * from "./schema";
