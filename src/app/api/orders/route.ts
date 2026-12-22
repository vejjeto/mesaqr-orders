import { createOrder, listOrders } from "@/core/orders";
import {
  CreateOrderInputSchema,
  ORDER_STATUSES,
  type OrderStatus,
} from "@/core/types";
import { getRequestId } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { handleRouteError } from "@/lib/route-errors";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status")?.trim();
    const rawLimit = searchParams.get("limit")?.trim();

    let status: OrderStatus | undefined;
    if (rawStatus) {
      if (!(ORDER_STATUSES as readonly string[]).includes(rawStatus)) {
        return problemResponse({
          status: 400,
          title: "Invalid Status Filter",
          detail: `Status "${rawStatus}" is not valid. Expected one of: ${ORDER_STATUSES.join(", ")}.`,
          code: "INVALID_STATUS_FILTER",
          requestId,
          instance: "/api/orders",
        });
      }
      status = rawStatus as OrderStatus;
    }

    const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
    const orders = listOrders({
      ...(status ? { status } : {}),
      ...(parsedLimit && Number.isSafeInteger(parsedLimit)
        ? { limit: parsedLimit }
        : {}),
    });
    return jsonResponse({ orders }, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId, "/api/orders");
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const rawBody: unknown = await request.json();
    const parsed = CreateOrderInputSchema.parse(rawBody);
    const result = createOrder(parsed);
    return jsonResponse(result, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId, "/api/orders");
  }
}
