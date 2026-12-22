import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { GET as getAnalytics } from "@/app/api/analytics/route";
import { PATCH as patchAvailability } from "@/app/api/menu/[id]/availability/route";
import { GET as getMenu } from "@/app/api/menu/route";
import { PATCH as patchOrderStatus } from "@/app/api/orders/[id]/status/route";
import { GET as getOrders, POST as postOrder } from "@/app/api/orders/route";
import { GET as getTableQr } from "@/app/api/qr/table/[table]/route";
import { kdsBroker } from "@/core/kds-broker";
import type { KdsEvent, MenuItemDto, OrderDto } from "@/core/types";
import { resetDatabaseReadyCache } from "@/db/ensure-ready";
import { closeDb } from "@/db/index";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("Orders, Menu, QR & Analytics API integration", () => {
  let tmpDir: string;
  let previousDbUrl: string | undefined;

  beforeAll(() => {
    previousDbUrl = process.env.DATABASE_URL;
    tmpDir = mkdtempSync(path.join(os.tmpdir(), "mesaqr-orders-api-"));
    process.env.DATABASE_URL = `file:${path.join(tmpDir, "test.db")}`;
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

  it("loads seeded restaurant and 12 menu items across 4 categories", async () => {
    const res = getMenu(new Request("http://localhost:3012/api/menu"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();

    const body = (await res.json()) as {
      restaurant: { slug: string; name: string };
      items: MenuItemDto[];
    };
    expect(body.restaurant.slug).toBe("brasa-urbana");
    expect(body.items).toHaveLength(12);
    const categories = new Set(body.items.map((item) => item.category));
    expect(categories.size).toBe(4);
  });

  it("creates transactional order, computes exact cents server-side, and broadcasts SSE event", async () => {
    const capturedEvents: KdsEvent[] = [];
    const unsubscribe = kdsBroker.subscribe((ev) => capturedEvents.push(ev));

    try {
      const req = new Request("http://localhost:3012/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug: "brasa-urbana",
          orderType: "table",
          tableNumber: "5",
          customerName: "Mesa 5 · Laura",
          notes: "Bien doradas",
          items: [
            {
              menuItemId: "item_smash_brasa",
              quantity: 2,
              modifierIds: ["mod_extra_queso", "mod_papas_trufadas"],
            },
          ],
        }),
      });

      const res = await postOrder(req);
      expect(res.status).toBe(201);
      const data = (await res.json()) as {
        order: OrderDto;
        whatsappUrl: string;
      };
      // (1350 + 150 + 350) * 2 = 3700 cents
      expect(data.order.subtotalCents).toBe(3700);
      expect(data.order.totalCents).toBe(3700);
      expect(data.order.status).toBe("new");
      expect(data.order.tableNumber).toBe("5");
      expect(data.whatsappUrl).toContain("https://wa.me/");

      expect(capturedEvents).toHaveLength(1);
      expect(capturedEvents[0]?.type).toBe("order:created");
      expect(capturedEvents[0]?.order.id).toBe(data.order.id);
    } finally {
      unsubscribe();
    }
  });

  it("rejects sold-out dishes with RFC 7807 HTTP 409 after 1-click availability toggle", async () => {
    const toggleOff = await patchAvailability(
      new Request(
        "http://localhost:3012/api/menu/item_volcan_choco/availability",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isAvailable: false }),
        },
      ),
      { params: Promise.resolve({ id: "item_volcan_choco" }) },
    );
    expect(toggleOff.status).toBe(200);

    const rejectedRes = await postOrder(
      new Request("http://localhost:3012/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType: "pickup",
          customerName: "Carlos",
          items: [{ menuItemId: "item_volcan_choco", quantity: 1 }],
        }),
      }),
    );

    expect(rejectedRes.status).toBe(409);
    expect(rejectedRes.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    const problem = (await rejectedRes.json()) as {
      status: number;
      code: string;
      detail: string;
    };
    expect(problem.status).toBe(409);
    expect(problem.code).toBe("ITEM_SOLD_OUT");

    // Re-enable for clean state
    const toggleOn = await patchAvailability(
      new Request(
        "http://localhost:3012/api/menu/item_volcan_choco/availability",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isAvailable: true }),
        },
      ),
      { params: Promise.resolve({ id: "item_volcan_choco" }) },
    );
    expect(toggleOn.status).toBe(200);
  });

  it("validates payloads with Zod (400) and enforces KDS status transitions (200 / 409)", async () => {
    const invalidRes = await postOrder(
      new Request("http://localhost:3012/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType: "table",
          customerName: "Sin Mesa",
          items: [{ menuItemId: "item_smash_brasa", quantity: 1 }],
        }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const listRes = getOrders(
      new Request("http://localhost:3012/api/orders?status=new"),
    );
    expect(listRes.status).toBe(200);
    const { orders } = (await listRes.json()) as { orders: OrderDto[] };
    const target = orders[0]!;

    const toPrep = await patchOrderStatus(
      new Request(`http://localhost:3012/api/orders/${target.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "preparing" }),
      }),
      { params: Promise.resolve({ id: target.id }) },
    );
    expect(toPrep.status).toBe(200);

    const illegalJump = await patchOrderStatus(
      new Request(`http://localhost:3012/api/orders/${target.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      }),
      { params: Promise.resolve({ id: target.id }) },
    );
    expect(illegalJump.status).toBe(409);
  });

  it("returns printable Table QR SVG and accurate analytics summary", async () => {
    const qrRes = await getTableQr(
      new Request("http://localhost:3012/api/qr/table/4"),
      { params: Promise.resolve({ table: "4" }) },
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get("content-type")).toContain("image/svg+xml");
    const svg = await qrRes.text();
    expect(svg).toContain("MESA 4");

    const badQrRes = await getTableQr(
      new Request("http://localhost:3012/api/qr/table/invalid"),
      { params: Promise.resolve({ table: "invalid" }) },
    );
    expect(badQrRes.status).toBe(400);

    const analyticsRes = getAnalytics(
      new Request("http://localhost:3012/api/analytics"),
    );
    expect(analyticsRes.status).toBe(200);
    const analytics = (await analyticsRes.json()) as {
      totalRevenueCents: number;
      deliveryCommissionSavedCents: number;
      topDishes: Array<{ name: string; revenueCents: number }>;
    };
    expect(analytics.totalRevenueCents).toBeGreaterThan(0);
    expect(analytics.deliveryCommissionSavedCents).toBe(
      Math.round((analytics.totalRevenueCents * 2800) / 10_000),
    );
    expect(analytics.topDishes.length).toBeGreaterThan(0);
  });
});
