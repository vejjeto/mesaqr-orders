import { getRequestId } from "@/lib/logger";
import { jsonResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "MesaQR Orders API",
    version: "2.0.0",
    description:
      "Digital QR Restaurant Menu, Zero-Commission Table/WhatsApp Ordering, Printable Table QR SVG Generator & Real-Time SSE Kitchen Display System.",
  },
  paths: {
    "/api/health": {
      get: {
        summary: "Liveness probe",
        responses: { "200": { description: "Service is alive" } },
      },
    },
    "/api/ready": {
      get: {
        summary: "Readiness probe (SQLite WAL check)",
        responses: {
          "200": { description: "Database ready" },
          "503": { description: "Database unavailable (RFC 7807)" },
        },
      },
    },
    "/api/metrics": {
      get: {
        summary: "Prometheus metrics scrape endpoint",
        responses: {
          "200": { description: "Prometheus text format metrics" },
        },
      },
    },
    "/api/menu": {
      get: {
        summary: "Fetch restaurant profile and menu items",
        parameters: [
          {
            name: "slug",
            in: "query",
            required: false,
            schema: { type: "string", default: "brasa-urbana" },
          },
        ],
        responses: {
          "200": { description: "Restaurant and menu catalog" },
          "404": { description: "Restaurant not found (RFC 7807)" },
        },
      },
    },
    "/api/menu/{id}/availability": {
      patch: {
        summary: "Toggle dish availability (Available / Sold Out)",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["isAvailable"],
                properties: { isAvailable: { type: "boolean" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "Updated menu item" },
          "404": { description: "Menu item not found (RFC 7807)" },
        },
      },
    },
    "/api/orders": {
      get: {
        summary: "List orders with optional status filter",
        parameters: [
          {
            name: "status",
            in: "query",
            required: false,
            schema: {
              type: "string",
              enum: ["new", "preparing", "ready", "delivered", "cancelled"],
            },
          },
        ],
        responses: { "200": { description: "Order list" } },
      },
      post: {
        summary:
          "Create transactional order (rejects sold-out dishes with 409) & notify KDS SSE",
        responses: {
          "201": { description: "Order created + WhatsApp checkout URL" },
          "400": { description: "Validation error (RFC 7807)" },
          "409": { description: "Item sold out (RFC 7807)" },
        },
      },
    },
    "/api/orders/{id}/status": {
      patch: {
        summary:
          "Advance KDS order state (new -> preparing -> ready -> delivered) & notify SSE",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Order updated" },
          "404": { description: "Order not found (RFC 7807)" },
          "409": { description: "Invalid status transition (RFC 7807)" },
        },
      },
    },
    "/api/kds/stream": {
      get: {
        summary: "Real-time Server-Sent Events stream for KDS displays",
        responses: {
          "200": {
            description:
              "text/event-stream emitting order:created and order:updated",
          },
        },
      },
    },
    "/api/qr/table/{table}": {
      get: {
        summary: "Generate printable branded table QR SVG",
        parameters: [
          {
            name: "table",
            in: "path",
            required: true,
            schema: { type: "integer", minimum: 1, maximum: 99 },
          },
        ],
        responses: {
          "200": { description: "image/svg+xml printable QR card" },
          "400": { description: "Invalid table number (RFC 7807)" },
        },
      },
    },
    "/api/analytics": {
      get: {
        summary:
          "Revenue, avg ticket, delivery commission saved (28%) and top dishes",
        responses: { "200": { description: "Analytics summary" } },
      },
    },
  },
};

export function GET(request: Request) {
  const requestId = getRequestId(request);
  return jsonResponse(OPENAPI_SPEC, { requestId });
}
