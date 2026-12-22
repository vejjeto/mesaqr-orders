import { KdsBroker, formatSseEvent } from "@/core/kds-broker";
import { canTransitionOrderStatus } from "@/core/orders";
import {
  calculateDeliverySavingsCents,
  calculateLineTotalCents,
  calculateOrderTotalsCents,
  formatCurrencyCents,
} from "@/core/pricing";
import {
  buildTableMenuUrl,
  generateTableQrSvg,
  parseTableNumber,
} from "@/core/qr-table";
import type { KdsEvent, OrderDto } from "@/core/types";
import {
  buildWhatsAppCheckoutUrl,
  formatWhatsAppOrderMessage,
  sanitizeWhatsAppDigits,
} from "@/core/whatsapp";
import { describe, expect, it } from "vitest";

const SAMPLE_ORDER: OrderDto = {
  id: "ord_test_1",
  orderCode: "ORD-2001",
  restaurantId: "rest_brasa_urbana",
  orderType: "pickup",
  tableNumber: null,
  customerName: "Sofía Castro",
  customerPhone: "+52 55 1234 5678",
  status: "new",
  subtotalCents: 3700,
  totalCents: 3700,
  notes: "Sin cebolla",
  createdAt: "2026-01-01T12:00:00.000Z",
  updatedAt: "2026-01-01T12:00:00.000Z",
  items: [
    {
      id: "oi_1",
      orderId: "ord_test_1",
      menuItemId: "item_smash_brasa",
      itemName: "Smashed Brasa Burger",
      quantity: 2,
      unitPriceCents: 1350,
      modifiers: [
        { id: "mod_extra_queso", name: "Extra queso cheddar", priceCents: 150 },
        { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
      ],
      lineTotalCents: 3700,
    },
  ],
};

describe("Pricing (integer cents, zero floats)", () => {
  it("computes exact line totals with modifiers and quantity", () => {
    const lineTotal = calculateLineTotalCents(
      1350,
      [{ priceCents: 150 }, { priceCents: 350 }],
      2,
    );
    expect(lineTotal).toBe(3700);
  });

  it("rejects floats, negatives, and zero quantities", () => {
    expect(() => calculateLineTotalCents(13.5, [], 1)).toThrow(RangeError);
    expect(() => calculateLineTotalCents(-100, [], 1)).toThrow(RangeError);
    expect(() =>
      calculateLineTotalCents(1000, [{ priceCents: -50 }], 1),
    ).toThrow(RangeError);
    expect(() => calculateLineTotalCents(1000, [], 0)).toThrow(RangeError);
  });

  it("aggregates order totals and 28% delivery commission savings in integer cents", () => {
    const totals = calculateOrderTotalsCents([
      { lineTotalCents: 3700 },
      { lineTotalCents: 900 },
    ]);
    expect(totals).toEqual({ subtotalCents: 4600, totalCents: 4600 });
    expect(calculateDeliverySavingsCents(10_000)).toBe(2800);
    expect(formatCurrencyCents(3700, "USD", "en-US")).toBe("$37.00");
  });
});

describe("KDS State Machine & SSE Broker", () => {
  it("enforces strict KDS transitions (new -> preparing -> ready -> delivered)", () => {
    expect(canTransitionOrderStatus("new", "preparing")).toBe(true);
    expect(canTransitionOrderStatus("preparing", "ready")).toBe(true);
    expect(canTransitionOrderStatus("ready", "delivered")).toBe(true);
    expect(canTransitionOrderStatus("new", "delivered")).toBe(false);
    expect(canTransitionOrderStatus("ready", "preparing")).toBe(false);
    expect(canTransitionOrderStatus("delivered", "new")).toBe(false);
  });

  it("delivers SSE events immediately, isolates failing listeners, and cleans up on unsubscribe", () => {
    const broker = new KdsBroker();
    const received: KdsEvent[] = [];

    const unsubBad = broker.subscribe(() => {
      throw new Error("broken client socket");
    });
    const unsubGood = broker.subscribe((ev) => {
      received.push(ev);
    });

    expect(broker.getSubscriberCount()).toBe(2);

    const event: KdsEvent = {
      type: "order:created",
      order: SAMPLE_ORDER,
      emittedAt: "2026-01-01T12:00:01.000Z",
    };
    broker.publish(event);

    expect(received).toHaveLength(1);
    expect(received[0]?.order.orderCode).toBe("ORD-2001");
    expect(formatSseEvent(event)).toContain("event: order:created\ndata: ");

    unsubBad();
    unsubGood();
    expect(broker.getSubscriberCount()).toBe(0);
  });
});

describe("WhatsApp Checkout & Printable Table QR SVG", () => {
  it("formats clean WhatsApp summary and builds sanitized wa.me URL", () => {
    const msg = formatWhatsAppOrderMessage(SAMPLE_ORDER, {
      name: "Brasa Urbana Kitchen",
      currency: "USD",
    });
    expect(msg).toContain("ORD-2001");
    expect(msg).toContain("2x Smashed Brasa Burger");
    expect(msg).toContain("Extra queso cheddar");
    expect(msg).toContain("Sin cebolla");

    expect(sanitizeWhatsAppDigits("+52 (55) 1234-5678")).toBe("525512345678");
    const url = buildWhatsAppCheckoutUrl("+52 55 1234 5678", msg);
    expect(url.startsWith("https://wa.me/525512345678?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toBe(msg);
  });

  it("generates branded table QR SVG and XML-escapes untrusted text", async () => {
    expect(parseTableNumber("4")).toBe(4);
    expect(parseTableNumber("0")).toBeNull();
    expect(parseTableNumber("abc")).toBeNull();
    expect(buildTableMenuUrl("http://localhost:3012/", "brasa-urbana", 4)).toBe(
      "http://localhost:3012/m/brasa-urbana?table=4",
    );

    const svg = await generateTableQrSvg({
      baseUrl: "http://localhost:3012",
      slug: "brasa-urbana",
      restaurantName: "Brasa <Script> & Grill",
      tableNumber: 4,
    });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("MESA 4");
    expect(svg).toContain("BRASA &lt;SCRIPT&gt; &amp; GRILL");
    expect(svg).not.toContain("<Script>");
  });
});
