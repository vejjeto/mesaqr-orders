import { loadEnv } from "@/lib/env";
import { getRawDb } from "./index";
import { runMigrations } from "./migrate";
import { seedDatabase } from "./seed";

const globalForReady = globalThis as typeof globalThis & {
  __mesaqrReadyUrl?: string | undefined;
};

export function ensureDatabaseReady(options?: { seed?: boolean }): void {
  const env = loadEnv();
  const shouldSeed = options?.seed ?? true;
  const cacheKey = `${env.DATABASE_URL}|seed=${shouldSeed ? "1" : "0"}`;
  if (globalForReady.__mesaqrReadyUrl === cacheKey) {
    return;
  }
  const raw = getRawDb();
  runMigrations(raw);
  if (shouldSeed) {
    seedDatabase(raw);
  }
  globalForReady.__mesaqrReadyUrl = cacheKey;
}

export function resetDatabaseReadyCache(): void {
  globalForReady.__mesaqrReadyUrl = undefined;
}
