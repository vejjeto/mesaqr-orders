import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestId = getRequestId(request);
  return jsonResponse(
    {
      status: "ok",
      service: "mesaqr-orders",
      version: "2.0.0",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { requestId },
  );
}
