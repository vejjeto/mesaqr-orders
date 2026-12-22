import { getMetricsSnapshot } from "@/core/orders";
import { getRequestId } from "@/lib/logger";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  const m = getMetricsSnapshot();

  const body = [
    "# HELP mesaqr_db_ready Whether embedded SQLite database is ready (1 = ready, 0 = unavailable)",
    "# TYPE mesaqr_db_ready gauge",
    `mesaqr_db_ready ${m.dbReady}`,
    "# HELP mesaqr_menu_items_total Total menu items configured",
    "# TYPE mesaqr_menu_items_total gauge",
    `mesaqr_menu_items_total ${m.menuItemsTotal}`,
    "# HELP mesaqr_orders_total Total orders recorded",
    "# TYPE mesaqr_orders_total gauge",
    `mesaqr_orders_total ${m.ordersTotal}`,
    "# HELP mesaqr_kds_active_orders Active orders currently in KDS (new, preparing, ready)",
    "# TYPE mesaqr_kds_active_orders gauge",
    `mesaqr_kds_active_orders ${m.kdsActiveOrders}`,
    "# HELP mesaqr_kds_sse_clients Active KDS SSE subscribers",
    "# TYPE mesaqr_kds_sse_clients gauge",
    `mesaqr_kds_sse_clients ${m.kdsSseClients}`,
    "",
  ].join("\n");

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    },
  });
}
