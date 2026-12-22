import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { GET as getDocs } from "@/app/api/docs/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getMetrics } from "@/app/api/metrics/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { GET as getReady } from "@/app/api/ready/route";
import { resetDatabaseReadyCache } from "@/db/ensure-ready";
import { closeDb, resolveSqliteFilePath } from "@/db/index";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("Observability, OpenAPI & DB Guardrails", () => {
  let tmpDir: string;
  let previousDbUrl: string | undefined;

  beforeAll(() => {
    previousDbUrl = process.env.DATABASE_URL;
    tmpDir = mkdtempSync(path.join(os.tmpdir(), "mesaqr-orders-obs-"));
    process.env.DATABASE_URL = `file:${path.join(tmpDir, "obs.db")}`;
    closeDb();
    resetDatabaseReadyCache();
  });

  afterAll(() => {
    closeDb();
    resetDatabaseReadyCache();
    if (previousDbUrl === undefined) {
      Reflect.deleteProperty(process.env, "DATABASE_URL");
    } else {
      process.env.DATABASE_URL = previousDbUrl;
    }
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it("fails fast if DATABASE_URL points to postgres://", () => {
    expect(() =>
      resolveSqliteFilePath("postgres://user:pass@localhost:5432/mesaqr"),
    ).toThrow(/Unsupported DATABASE_URL/);
    expect(() =>
      resolveSqliteFilePath("postgresql://localhost:5432/mesaqr"),
    ).toThrow(/Unsupported DATABASE_URL/);
  });

  it("exposes /api/health and /api/ready with x-request-id propagation", async () => {
    const healthRes = getHealth(
      new Request("http://localhost:3012/api/health", {
        headers: { "x-request-id": "req-health-123" },
      }),
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-request-id")).toBe("req-health-123");
    const health = (await healthRes.json()) as {
      status: string;
      service: string;
    };
    expect(health.status).toBe("ok");
    expect(health.service).toBe("mesaqr-orders");

    const readyRes = getReady(new Request("http://localhost:3012/api/ready"));
    expect(readyRes.status).toBe(200);
    const ready = (await readyRes.json()) as { status: string; db: string };
    expect(ready.status).toBe("ready");
    expect(ready.db).toBe("sqlite-wal-ok");
  });

  it("exposes Prometheus metrics and OpenAPI 3.1 docs", async () => {
    const metricsRes = getMetrics(
      new Request("http://localhost:3012/api/metrics"),
    );
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.headers.get("content-type")).toContain("text/plain");
    const text = await metricsRes.text();
    expect(text).toContain("mesaqr_db_ready 1");
    expect(text).toContain("mesaqr_menu_items_total 12");
    expect(text).toContain("mesaqr_orders_total 8");
    expect(text).toContain("mesaqr_kds_active_orders 6");

    const specRes = getOpenApi(
      new Request("http://localhost:3012/api/openapi.json"),
    );
    expect(specRes.status).toBe(200);
    const spec = (await specRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/kds/stream"]).toBeDefined();
    expect(spec.paths["/api/qr/table/{table}"]).toBeDefined();

    const docsRes = getDocs(new Request("http://localhost:3012/api/docs"));
    expect(docsRes.status).toBe(200);
    expect(docsRes.headers.get("content-type")).toContain("text/html");
  });
});
