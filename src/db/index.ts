import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { loadEnv } from "@/lib/env";
import { type SqliteRemoteDatabase, drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";

export type MesaQrDb = SqliteRemoteDatabase<typeof schema>;

interface DbState {
  url: string;
  raw: DatabaseSync;
  drizzleDb: MesaQrDb;
}

const globalForDb = globalThis as typeof globalThis & {
  __mesaqrDbState?: DbState | undefined;
};

export function resolveSqliteFilePath(databaseUrl: string): string {
  const trimmed = databaseUrl.trim();
  if (/^postgres(ql)?:\/\//i.test(trimmed)) {
    throw new Error(
      `Unsupported DATABASE_URL "${trimmed}". MesaQR Orders uses embedded SQLite (node:sqlite) and expects a "file:./data/mesaqr.db" or ":memory:" URL.`,
    );
  }
  if (trimmed === ":memory:" || trimmed === "file::memory:") {
    return ":memory:";
  }
  const withoutScheme = trimmed.startsWith("file:")
    ? trimmed.slice("file:".length)
    : trimmed;
  return path.isAbsolute(withoutScheme)
    ? withoutScheme
    : path.resolve(process.cwd(), withoutScheme);
}

function toSqlParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (
      value === null ||
      value === undefined ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "bigint" ||
      value instanceof Uint8Array
    ) {
      return value ?? null;
    }
    if (typeof value === "boolean") {
      return value ? 1 : 0;
    }
    return String(value);
  });
}

function createProxyDb(raw: DatabaseSync): MesaQrDb {
  return drizzle(
    async (sql, params, method) => {
      const stmt = raw.prepare(sql);
      const bound = toSqlParams(params);
      if (method === "run") {
        stmt.run(...bound);
        return { rows: [] };
      }
      stmt.setReturnArrays(true);
      if (method === "get") {
        const row = stmt.get(...bound) as unknown as unknown[] | undefined;
        return { rows: row ?? [] };
      }
      const rows = stmt.all(...bound) as unknown as unknown[][];
      return { rows };
    },
    { schema },
  );
}

function openDatabase(databaseUrl: string): DbState {
  const filePath = resolveSqliteFilePath(databaseUrl);
  if (filePath !== ":memory:") {
    mkdirSync(path.dirname(filePath), { recursive: true });
  }
  const raw = new DatabaseSync(filePath);
  raw.exec("PRAGMA foreign_keys = ON;");
  if (filePath !== ":memory:") {
    raw.exec("PRAGMA journal_mode = WAL;");
  }
  raw.exec("PRAGMA synchronous = NORMAL;");
  raw.exec("PRAGMA busy_timeout = 5000;");
  return {
    url: databaseUrl,
    raw,
    drizzleDb: createProxyDb(raw),
  };
}

function getState(): DbState {
  const env = loadEnv();
  const current = globalForDb.__mesaqrDbState;
  if (current && current.url === env.DATABASE_URL) {
    return current;
  }
  if (current) {
    try {
      current.raw.close();
    } catch {
      // Ignore close errors during test DB switch.
    }
  }
  const next = openDatabase(env.DATABASE_URL);
  globalForDb.__mesaqrDbState = next;
  return next;
}

export function getRawDb(): DatabaseSync {
  return getState().raw;
}

export function getDb(): MesaQrDb {
  return getState().drizzleDb;
}

export function runInImmediateTransaction<T>(
  fn: (raw: DatabaseSync) => T,
  rawDb?: DatabaseSync,
): T {
  const raw = rawDb ?? getRawDb();
  raw.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(raw);
    raw.exec("COMMIT;");
    return result;
  } catch (error) {
    try {
      raw.exec("ROLLBACK;");
    } catch {
      // Already rolled back by SQLite.
    }
    throw error;
  }
}

export function closeDb(): void {
  const current = globalForDb.__mesaqrDbState;
  if (current) {
    try {
      current.raw.close();
    } catch {
      // Ignore double close.
    }
    globalForDb.__mesaqrDbState = undefined;
  }
}
