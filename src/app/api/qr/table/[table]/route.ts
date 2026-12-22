import { getMenuWithRestaurant } from "@/core/orders";
import { generateTableQrSvg, parseTableNumber } from "@/core/qr-table";
import { DEFAULT_RESTAURANT_SLUG } from "@/db/seed";
import { loadEnv } from "@/lib/env";
import { getRequestId } from "@/lib/logger";
import { problemResponse } from "@/lib/problem-details";
import { handleRouteError } from "@/lib/route-errors";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ table: string }> },
) {
  const requestId = getRequestId(request);
  const { table } = await context.params;
  try {
    const tableNumber = parseTableNumber(table);
    if (tableNumber === null) {
      return problemResponse({
        status: 400,
        title: "Invalid Table Number",
        detail: `Table "${table}" must be an integer between 1 and 99.`,
        code: "INVALID_TABLE_NUMBER",
        requestId,
        instance: `/api/qr/table/${table}`,
      });
    }

    const url = new URL(request.url);
    const slug =
      url.searchParams.get("slug")?.trim() || DEFAULT_RESTAURANT_SLUG;
    const { restaurant } = getMenuWithRestaurant(slug);
    const env = loadEnv();
    const origin =
      url.origin && url.origin !== "null"
        ? url.origin
        : env.NEXT_PUBLIC_APP_URL;

    const svg = await generateTableQrSvg({
      baseUrl: origin,
      slug: restaurant.slug,
      restaurantName: restaurant.name,
      tableNumber,
      accentColor: restaurant.accentColor,
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Disposition": `inline; filename="mesaqr-${restaurant.slug}-mesa-${tableNumber}.svg"`,
        "Cache-Control": "public, max-age=300",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    return handleRouteError(error, requestId, `/api/qr/table/${table}`);
  }
}
