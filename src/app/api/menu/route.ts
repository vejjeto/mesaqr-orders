import { getMenuWithRestaurant } from "@/core/orders";
import { DEFAULT_RESTAURANT_SLUG } from "@/db/seed";
import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";
import { handleRouteError } from "@/lib/route-errors";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug")?.trim() || DEFAULT_RESTAURANT_SLUG;
    const data = getMenuWithRestaurant(slug);
    return jsonResponse(data, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId, "/api/menu");
  }
}
