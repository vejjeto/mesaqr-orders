import { getRequestId } from "@/lib/logger";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DOCS_HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>MesaQR Orders · API Docs</title>
  <style>
    body { margin:0; font-family:Inter,system-ui,sans-serif; background:#09090b; color:#f4f4f5; padding:2rem; }
    main { max-width:860px; margin:0 auto; }
    h1 { font-size:1.75rem; margin-bottom:0.25rem; }
    p { color:#a1a1aa; }
    a { color:#fb923c; }
    .card { border:1px solid #27272a; background:#18181b; border-radius:12px; padding:1rem 1.25rem; margin:0.75rem 0; }
    .method { display:inline-block; font-family:monospace; font-weight:700; font-size:0.75rem; padding:0.2rem 0.5rem; border-radius:6px; margin-right:0.5rem; }
    .get { background:#064e3b; color:#6ee7b7; }
    .post { background:#7c2d12; color:#fdba74; }
    .patch { background:#1e3a8a; color:#93c5fd; }
    code { font-family:ui-monospace,monospace; font-size:0.9rem; }
  </style>
</head>
<body>
  <main>
    <h1>MesaQR Orders API v2.0</h1>
    <p>OpenAPI 3.1 JSON disponible en <a href="/api/openapi.json">/api/openapi.json</a>. Todos los errores siguen RFC 7807 (<code>application/problem+json</code>) e incluyen <code>x-request-id</code>.</p>
    <div class="card"><span class="method get">GET</span><code>/api/menu?slug=brasa-urbana</code> — Catálogo y perfil del restaurante.</div>
    <div class="card"><span class="method patch">PATCH</span><code>/api/menu/:id/availability</code> — Activar o marcar agotado un platillo en 1 clic.</div>
    <div class="card"><span class="method get">GET</span><code>/api/orders?status=new</code> — Listar pedidos con líneas y modificadores.</div>
    <div class="card"><span class="method post">POST</span><code>/api/orders</code> — Crear pedido transaccional (<code>BEGIN IMMEDIATE</code>), valida stock (<code>409</code> si agotado) y emite evento SSE al KDS.</div>
    <div class="card"><span class="method patch">PATCH</span><code>/api/orders/:id/status</code> — Avanzar estado en cocina (<code>new → preparing → ready → delivered</code>).</div>
    <div class="card"><span class="method get">GET</span><code>/api/kds/stream</code> — Stream Server-Sent Events (<code>text/event-stream</code>) con heartbeat cada 15s.</div>
    <div class="card"><span class="method get">GET</span><code>/api/qr/table/:table</code> — Genera tarjeta QR imprimible en SVG (<code>image/svg+xml</code>).</div>
    <div class="card"><span class="method get">GET</span><code>/api/analytics</code> — KPIs en centavos enteros, top platillos y comisión ahorrada (28%).</div>
    <div class="card"><span class="method get">GET</span><code>/api/health</code> · <code>/api/ready</code> · <code>/api/metrics</code> — Observabilidad y Prometheus.</div>
  </main>
</body>
</html>`;

export function GET(request: Request) {
  const requestId = getRequestId(request);
  return new NextResponse(DOCS_HTML, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "x-request-id": requestId,
    },
  });
}
