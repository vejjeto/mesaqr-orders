import { updateOrderStatus } from "@/core/orders";
import { UpdateOrderStatusInputSchema } from "@/core/types";
import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";
import { handleRouteError } from "@/lib/route-errors";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  const { id } = await context.params;
  try {
    const rawBody: unknown = await request.json();
    const parsed = UpdateOrderStatusInputSchema.parse(rawBody);
    const order = updateOrderStatus(id, parsed.status);
    return jsonResponse({ order }, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId, `/api/orders/${id}/status`);
  }
}
