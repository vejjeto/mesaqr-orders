import { getAnalyticsSummary } from "@/core/orders";
import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";
import { handleRouteError } from "@/lib/route-errors";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const analytics = getAnalyticsSummary();
    return jsonResponse(analytics, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId, "/api/analytics");
  }
}
