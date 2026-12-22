import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRawDb } from "@/db/index";
import { getRequestId } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    ensureDatabaseReady();
    const raw = getRawDb();
    const probe = raw.prepare("SELECT 1 as ok").get() as
      | { ok: number }
      | undefined;
    if (probe?.ok !== 1) {
      throw new Error("SQLite readiness probe returned unexpected result");
    }
    return jsonResponse(
      {
        status: "ready",
        service: "mesaqr-orders",
        db: "sqlite-wal-ok",
        timestamp: new Date().toISOString(),
      },
      { requestId },
    );
  } catch (error) {
    return problemResponse({
      status: 503,
      title: "Service Unavailable",
      detail:
        error instanceof Error
          ? error.message
          : "Database readiness check failed.",
      code: "DB_NOT_READY",
      requestId,
      instance: "/api/ready",
    });
  }
}
